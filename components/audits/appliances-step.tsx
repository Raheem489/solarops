"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Minus, Plus } from "lucide-react";

import type { StepProps } from "@/components/audits/step-props";
import { NumberField, SelectField, TextField } from "@/components/forms/fields";
import { Section } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/currency";
import { createRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import type { LoadItem } from "@/lib/solarMath";
import type { Appliance, ApplianceCategory } from "@/types/models";

const CATEGORIES: { value: ApplianceCategory; label: string }[] = [
  { value: "cooling", label: "Cooling" },
  { value: "kitchen", label: "Kitchen & preservation" },
  { value: "utilities", label: "Utilities & office" },
];

type Choice = Omit<LoadItem, "quantity" | "day_hours" | "night_hours"> &
  Pick<Appliance, "default_day_hours" | "default_night_hours">;

export function AppliancesStep({ items, update }: StepProps) {
  const library = useLiveQuery(() => db.appliances.filter((a) => !a.deleted_at).toArray());
  if (!library) return <p>Loading…</p>;

  function changeQuantity(choice: Choice, delta: number) {
    update((audit) => ({ items: withQuantityChange(audit.items, choice, delta) }));
  }

  return (
    <>
      {CATEGORIES.map(({ value, label }) => (
        <Section key={value} title={label}>
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {library
              .filter((a) => a.category === value)
              .map((appliance) => (
                <ApplianceRow
                  key={appliance.id}
                  appliance={appliance}
                  item={items.find((i) => i.appliance_id === appliance.id)}
                  onChange={(delta) =>
                    changeQuantity({ ...appliance, appliance_id: appliance.id }, delta)
                  }
                />
              ))}
          </ul>
        </Section>
      ))}
      <CustomAppliance
        onAdded={(appliance) => changeQuantity({ ...appliance, appliance_id: appliance.id }, 1)}
      />
    </>
  );
}

function withQuantityChange(items: LoadItem[], choice: Choice, delta: number): LoadItem[] {
  const existing = items.find((i) => i.appliance_id === choice.appliance_id);
  if (existing) {
    return items
      .map((i) => (i === existing ? { ...i, quantity: i.quantity + delta } : i))
      .filter((i) => i.quantity > 0);
  }
  if (delta < 1) return items;
  return [
    ...items,
    {
      appliance_id: choice.appliance_id,
      name: choice.name,
      running_watts: choice.running_watts,
      surge_watts: choice.surge_watts,
      quantity: delta,
      day_hours: choice.default_day_hours,
      night_hours: choice.default_night_hours,
    },
  ];
}

function ApplianceRow({
  appliance,
  item,
  onChange,
}: {
  appliance: Appliance;
  item: LoadItem | undefined;
  onChange: (delta: number) => void;
}) {
  // An audit may carry its own nameplate wattage, which then takes priority over the library.
  const { running_watts, surge_watts } = item ?? appliance;
  const quantity = item?.quantity ?? 0;
  return (
    <li className="flex min-h-16 items-center justify-between gap-4 px-4 py-2">
      <span>
        <span className="block font-semibold">{appliance.name}</span>
        <span className="block text-muted-foreground">
          {formatNumber(running_watts)} W
          {surge_watts > running_watts && `, ${formatNumber(surge_watts)} W surge`}
        </span>
      </span>
      <span className="flex shrink-0 items-center">
        {quantity > 0 && (
          <>
            <Button
              variant="outline"
              size="icon"
              aria-label={`Remove one ${appliance.name}`}
              onClick={() => onChange(-1)}
            >
              <Minus aria-hidden />
            </Button>
            <output
              aria-label={`${appliance.name} quantity`}
              className="w-10 text-center text-lg font-bold tabular-nums"
            >
              {quantity}
            </output>
          </>
        )}
        <Button
          variant="outline"
          size="icon"
          aria-label={`Add one ${appliance.name}`}
          onClick={() => onChange(1)}
        >
          <Plus aria-hidden />
        </Button>
      </span>
    </li>
  );
}

const BLANK = {
  name: "",
  category: "utilities" as ApplianceCategory,
  running_watts: 0,
  surge_watts: 0,
};

function CustomAppliance({ onAdded }: { onAdded: (appliance: Appliance) => void }) {
  const [form, setForm] = useState<typeof BLANK | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (!form) {
    return (
      <Button variant="outline" className="mt-6 w-full" onClick={() => setForm(BLANK)}>
        <Plus aria-hidden /> Add another appliance
      </Button>
    );
  }

  const set = (changes: Partial<typeof BLANK>) => setForm({ ...form, ...changes });

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    if (!form.name.trim() || form.running_watts <= 0) {
      setProblem("Enter a name and the running watts.");
      return;
    }
    try {
      const appliance = await createRecord(db.appliances, {
        ...form,
        name: form.name.trim(),
        surge_watts: Math.max(form.surge_watts, form.running_watts),
        default_day_hours: 0,
        default_night_hours: 0,
        is_custom: true,
      });
      onAdded(appliance);
      setForm(null);
      setProblem(null);
    } catch {
      setProblem("Could not save. Check that this phone has free space, then try again.");
    }
  }

  return (
    <Section title="Add another appliance">
      <form onSubmit={save} noValidate className="space-y-6">
        <TextField label="Name" value={form.name} onChange={(name) => set({ name })} />
        <SelectField
          label="Type"
          value={form.category}
          options={CATEGORIES}
          onChange={(category) => set({ category })}
        />
        <div className="grid grid-cols-2 gap-4">
          <NumberField
            label="Running watts"
            value={form.running_watts}
            onChange={(running_watts) => set({ running_watts })}
            max={100000}
          />
          <NumberField
            label="Surge watts"
            value={form.surge_watts}
            onChange={(surge_watts) => set({ surge_watts })}
            max={300000}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          Motors and compressors draw about 3 to 5 times their running watts when starting. Leave
          surge at 0 for lights and electronics. This appliance is saved for future audits.
        </p>
        {problem && (
          <p role="alert" className="font-semibold text-destructive">
            {problem}
          </p>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Button type="button" variant="outline" onClick={() => setForm(null)}>
            Cancel
          </Button>
          <Button type="submit">Add</Button>
        </div>
      </form>
    </Section>
  );
}
