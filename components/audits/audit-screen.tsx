"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { AppliancesStep } from "@/components/audits/appliances-step";
import { ClientForm } from "@/components/audits/client-form";
import { HoursStep } from "@/components/audits/hours-step";
import { ResultStep } from "@/components/audits/result-step";
import { PageHeader } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useRecord } from "@/hooks/use-records";
import { formatNumber } from "@/lib/currency";
import { createAudit, updateAudit } from "@/lib/db/audits";
import { softDeleteRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { cn } from "@/lib/utils";
import type { LoadAudit } from "@/types/models";

const STEPS = ["Client", "Loads", "Hours", "Result"];

export function AuditScreen() {
  const id = useSearchParams().get("id");
  if (!id) return <NewAudit />;
  return <ExistingAudit key={id} id={id} />;
}

function NewAudit() {
  return (
    <>
      <PageHeader title="New load audit" />
      <ClientForm
        submitLabel="Next: add loads"
        onSubmit={async (client) => {
          const audit = await createAudit(client);
          // Changes the URL without a request, so it works offline.
          window.history.replaceState(null, "", `/load-calc/edit?id=${audit.id}`);
        }}
      />
    </>
  );
}

function ExistingAudit({ id }: { id: string }) {
  const audit = useRecord(db.load_audits, id);
  if (audit === undefined) return <p>Loading…</p>;
  if (audit === null) return <p>This load audit is not on this device.</p>;
  return <AuditWizard audit={audit} />;
}

/** Every change is saved as it is made, so a phone call or dead battery loses nothing. */
function AuditWizard({ audit }: { audit: LoadAudit }) {
  const router = useRouter();
  const [step, setStep] = useState(audit.items.length > 0 ? 3 : 1);
  const [saveFailed, setSaveFailed] = useState(false);

  function goTo(next: number) {
    setStep(next);
    window.scrollTo(0, 0);
  }

  function update(change: Parameters<typeof updateAudit>[1]) {
    updateAudit(audit.id, change).then(
      () => setSaveFailed(false),
      () => setSaveFailed(true),
    );
  }

  async function remove() {
    if (!window.confirm(`Delete the load audit for ${audit.client_name}?`)) return;
    await softDeleteRecord(db.load_audits, audit.id);
    router.push("/load-calc");
  }

  return (
    <>
      <PageHeader title={audit.client_name} />
      <ol className="mb-6 grid grid-cols-4 gap-2">
        {STEPS.map((label, index) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => goTo(index)}
              aria-current={index === step ? "step" : undefined}
              className={cn(
                "h-11 w-full border-b-4 font-semibold outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring",
                index === step ? "border-primary text-primary" : "border-muted text-muted-foreground",
              )}
            >
              {label}
            </button>
          </li>
        ))}
      </ol>
      {saveFailed && (
        <p role="alert" className="mb-4 font-semibold text-destructive">
          The last change was not saved. Check that this phone has free space.
        </p>
      )}

      {step === 0 && (
        <ClientForm
          initial={audit}
          submitLabel="Save and continue"
          onSubmit={async (client) => {
            await updateAudit(audit.id, () => client);
            goTo(1);
          }}
        />
      )}
      {step === 1 && <AppliancesStep items={audit.items} update={update} />}
      {step === 2 && <HoursStep items={audit.items} update={update} />}
      {step === 3 && <ResultStep audit={audit} update={update} />}

      {(step === 1 || step === 2) && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 border-t bg-background md:bottom-0">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
            <p className="tabular-nums">
              <span className="block font-bold">
                {formatNumber(audit.sizing.runningWatts)} W running
              </span>
              <span className="block text-sm">
                {formatNumber(audit.sizing.peakSurgeWatts)} W surge ·{" "}
                {audit.sizing.recommendedInverterKva}kVA
              </span>
            </p>
            <Button disabled={audit.items.length === 0} onClick={() => goTo(step + 1)}>
              {step === 1 ? "Set hours" : "See result"}
            </Button>
          </div>
        </div>
      )}
      {step === 3 && (
        <Button variant="outline" className="mt-4 w-full text-destructive" onClick={remove}>
          Delete audit
        </Button>
      )}
    </>
  );
}
