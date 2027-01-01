"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import type { StepProps } from "@/components/audits/step-props";
import { NumberField, SelectField } from "@/components/forms/fields";
import { ProfileNeeded } from "@/components/settings/profile-needed";
import { Facts, Notice, Section } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-records";
import { formatNumber } from "@/lib/currency";
import { createQuoteFromAudit } from "@/lib/db/quotes";
import {
  INVERTER_SURGE_MULTIPLE,
  PEAK_SUN_HOURS,
  POWER_FACTOR,
  type BatteryChemistry,
  type Region,
  type SystemSizing,
} from "@/lib/solarMath";
import type { LoadAudit } from "@/types/models";

const REGIONS: { value: Region; label: string }[] = [
  { value: "south", label: `South (${PEAK_SUN_HOURS.south} sun hours)` },
  { value: "central", label: `Central (${PEAK_SUN_HOURS.central} sun hours)` },
  { value: "north", label: `North (${PEAK_SUN_HOURS.north} sun hours)` },
];
const CHEMISTRIES: { value: BatteryChemistry; label: string }[] = [
  { value: "LiFePO4", label: "Lithium (LiFePO4)" },
  { value: "LeadAcid", label: "Tubular / gel" },
];

export function ResultStep({ audit, update }: { audit: LoadAudit; update: StepProps["update"] }) {
  const { sizing } = audit;
  if (audit.items.length === 0) return <p>Add loads first.</p>;

  return (
    <>
      <div className="grid gap-6 md:grid-cols-3">
        <SelectField
          label="Region"
          value={audit.region}
          options={REGIONS}
          onChange={(region) => update(() => ({ region }))}
        />
        <SelectField
          label="Battery type"
          value={audit.battery_chemistry}
          options={CHEMISTRIES}
          onChange={(battery_chemistry) => update(() => ({ battery_chemistry }))}
        />
        <NumberField
          label="Backup hours"
          value={audit.autonomy_hours}
          max={72}
          hint="Counted from dusk"
          onChange={(autonomy_hours) => update(() => ({ autonomy_hours }))}
        />
      </div>

      <Section title="Recommended system">
        <Facts
          rows={[
            { label: "Inverter", value: `${sizing.recommendedInverterKva}kVA`, strong: true },
            { label: "Battery", value: `${formatNumber(sizing.batteryKwh)}kWh`, strong: true },
            {
              label: "Solar panels",
              value: `${formatNumber(sizing.solarArrayKw, 2)}kW`,
              strong: true,
            },
          ]}
        />
        <SizingAdvice sizing={sizing} />
      </Section>

      <Section title="Load">
        <Facts
          rows={[
            { label: "Running", value: `${formatNumber(sizing.runningWatts)} W` },
            { label: "Peak surge", value: `${formatNumber(sizing.peakSurgeWatts)} W` },
            { label: "Day energy", value: `${formatNumber(sizing.dayEnergyKwh)}kWh` },
            { label: "Night energy", value: `${formatNumber(sizing.nightEnergyKwh)}kWh` },
            { label: "Daily energy", value: `${formatNumber(sizing.dailyEnergyKwh)}kWh` },
          ]}
        />
      </Section>

      <CreateQuote audit={audit} />
    </>
  );
}

function SizingAdvice({ sizing }: { sizing: SystemSizing }) {
  const surgeCapacity =
    sizing.recommendedInverterKva * 1000 * POWER_FACTOR * INVERTER_SURGE_MULTIPLE;
  const advice = [
    sizing.inverterSizedBySurge &&
      "Motor starting surge, not running load, decided this inverter size.",
    sizing.simultaneousSurgeWatts > surgeCapacity &&
      `If every load starts at once, for example after an outage, the surge is ${formatNumber(
        sizing.simultaneousSurgeWatts,
      )} W. That is more than this inverter can take, so stagger the motors or fit delay timers.`,
    sizing.batteryKwh === 0 &&
      "Nothing runs during the backup hours, so no battery is included. Check the night hours.",
  ].filter((text): text is string => Boolean(text));

  if (advice.length === 0) return null;
  return (
    <div className="mt-4">
      <Notice>
        <ul className="space-y-2">
          {advice.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </Notice>
    </div>
  );
}

function CreateQuote({ audit }: { audit: LoadAudit }) {
  const router = useRouter();
  const profile = useProfile();
  const [state, setState] = useState<"idle" | "creating" | "failed">("idle");
  if (profile === undefined) return null;

  if (!profile) {
    return (
      <div className="mt-8">
        <ProfileNeeded text="Set your company details and dollar rate before quoting." />
      </div>
    );
  }

  if (profile.usd_to_ngn_rate <= 0) {
    return (
      <div className="mt-8">
        <ProfileNeeded text="Set today's dollar rate before quoting." />
      </div>
    );
  }

  async function create(currentProfile: NonNullable<typeof profile>) {
    setState("creating");
    try {
      const quote = await createQuoteFromAudit(audit, currentProfile);
      router.push(`/quotes/edit?id=${quote.id}`);
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="mt-8">
      <Button
        size="lg"
        className="w-full"
        disabled={state === "creating" || audit.sizing.recommendedInverterKva === 0}
        onClick={() => create(profile)}
      >
        Create quote
      </Button>
      {state === "failed" && (
        <p role="alert" className="mt-2 font-semibold text-destructive">
          Could not save the quote. Check that this phone has free space, then try again.
        </p>
      )}
    </div>
  );
}
