"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { ClientForm } from "@/components/audits/client-form";
import { ProfileNeeded } from "@/components/settings/profile-needed";
import { Notice, PageHeader, Steps } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useProfile, useRecord } from "@/hooks/use-records";
import { createGeneralQuote } from "@/lib/db/quotes";
import { db } from "@/lib/db/schema";
import { doesSolar } from "@/lib/trades";

export const QUOTE_STEPS = ["Client", "Items", "Send"];

/** A quote for any trade. Solar quotes start from a load audit instead. */
export function NewQuote() {
  const profile = useProfile();
  const customer = useRecord(db.customers, useSearchParams().get("customer") ?? "");
  if (profile === undefined || customer === undefined) return <p>Loading…</p>;

  return (
    <>
      <PageHeader title="New quote" />
      {!profile && <ProfileNeeded text="Add your company details before quoting." />}
      {profile && (
        <>
          {doesSolar(profile) && (
            <div className="mb-6">
              <Notice>
                <p className="mb-3">Quoting a new solar system? Start with a load audit.</p>
                <Button asChild variant="outline">
                  <Link href="/load-calc/edit">New load audit</Link>
                </Button>
              </Notice>
            </div>
          )}
          <Steps labels={QUOTE_STEPS} current={0} />
          <ClientForm
            submitLabel="Next: items and labour"
            askForWork
            customer={customer}
            onSubmit={async (client, job_description) => {
              const quote = await createGeneralQuote({ ...client, job_description }, profile);
              // Changes the URL without a request, so it works offline.
              window.history.replaceState(null, "", `/quotes/edit?id=${quote.id}`);
            }}
          />
        </>
      )}
    </>
  );
}
