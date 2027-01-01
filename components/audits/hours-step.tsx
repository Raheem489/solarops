"use client";

import type { StepProps } from "@/components/audits/step-props";
import { NumberField } from "@/components/forms/fields";
import { WINDOW_HOURS, type LoadItem } from "@/lib/solarMath";

export function HoursStep({ items, update }: StepProps) {
  if (items.length === 0) return <p>Add loads first.</p>;

  function change(id: string, changes: Partial<LoadItem>) {
    update((audit) => ({
      items: audit.items.map((i) => (i.appliance_id === id ? { ...i, ...changes } : i)),
    }));
  }

  return (
    <>
      <p className="mb-6">
        Enter how long each load actually runs. Fridges, freezers and ACs switch on and off, so
        count only the time the compressor is on.
      </p>
      <ul className="space-y-4">
        {items.map((item) => {
          const idle = item.day_hours + item.night_hours === 0;
          return (
            <li key={item.appliance_id} className="rounded-2xl border bg-card p-4">
              <h2 className="mb-4 font-bold">
                {item.quantity} x {item.name}
              </h2>
              <div className="grid grid-cols-2 gap-4">
                <NumberField
                  label="Day hours"
                  value={item.day_hours}
                  max={WINDOW_HOURS}
                  onChange={(day_hours) => change(item.appliance_id, { day_hours })}
                />
                <NumberField
                  label="Night hours"
                  value={item.night_hours}
                  max={WINDOW_HOURS}
                  onChange={(night_hours) => change(item.appliance_id, { night_hours })}
                />
              </div>
              {idle && (
                <p className="mt-2 font-semibold text-destructive">
                  With 0 hours, this load adds nothing to the battery or panels.
                </p>
              )}
              <details className="mt-2">
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primary">
                  Use nameplate watts
                </summary>
                <div className="mt-2 grid grid-cols-2 gap-4">
                  <NumberField
                    label="Running watts"
                    value={item.running_watts}
                    max={100000}
                    onChange={(running_watts) => change(item.appliance_id, { running_watts })}
                  />
                  <NumberField
                    label="Surge watts"
                    value={item.surge_watts}
                    max={300000}
                    onChange={(surge_watts) => change(item.appliance_id, { surge_watts })}
                  />
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}
