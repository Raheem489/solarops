"use client";

import { ClientForm } from "@/components/audits/client-form";
import { ProfileNeeded } from "@/components/settings/profile-needed";
import { PageHeader } from "@/components/shell/page-parts";
import { useProfile } from "@/hooks/use-records";
import { createGeneralQuote } from "@/lib/db/quotes";
import { doesSolar } from "@/lib/trades";

/** A quote for any trade. Solar quotes start from a load audit instead. */
export function NewQuote() {
  const profile = useProfile();
  if (profile === undefined) return <p>Loading…</p>;

  return (
    <>
      <PageHeader title="New quote" />
      {!profile && <ProfileNeeded text="Add your company details before quoting." />}
      {profile && (
        <>
          {doesSolar(profile) && (
            <p className="mb-6 text-muted-foreground">
              For repairs and other jobs. To quote a new solar system, start with a load audit.
            </p>
          )}
          <ClientForm
            submitLabel="Next: describe the job"
            onSubmit={async (client) => {
              const quote = await createGeneralQuote(client, profile);
              // Changes the URL without a request, so it works offline.
              window.history.replaceState(null, "", `/quotes/edit?id=${quote.id}`);
            }}
          />
        </>
      )}
    </>
  );
}
