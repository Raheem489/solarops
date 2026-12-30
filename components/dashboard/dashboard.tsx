"use client";

import { Plus } from "lucide-react";
import Link from "next/link";

import { QuoteRows } from "@/components/quotes/quote-list";
import { rateAge } from "@/components/quotes/rate-age";
import { Notice, PageHeader, Section } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useNow } from "@/hooks/use-now";
import { useProfile, useRecentRecords } from "@/hooks/use-records";
import { formatNaira } from "@/lib/currency";
import { db } from "@/lib/db/schema";
import type { Profile } from "@/types/models";

export function Dashboard() {
  const profile = useProfile();
  const quotes = useRecentRecords(db.quotes, 5);
  if (profile === undefined || !quotes) return <p>Loading…</p>;

  return (
    <>
      <PageHeader title={profile?.company_name ?? "Welcome"} />
      {profile ? (
        <RateCard profile={profile} />
      ) : (
        <Notice>
          <p className="mb-4">Add your company details and today&apos;s dollar rate to start quoting.</p>
          <Button asChild>
            <Link href="/settings">Set up profile</Link>
          </Button>
        </Notice>
      )}
      <Button asChild size="lg" className="mt-6 w-full">
        <Link href="/load-calc/edit">
          <Plus aria-hidden /> New load audit
        </Link>
      </Button>
      <Section title="Recent quotes">
        <QuoteRows quotes={quotes} />
      </Section>
    </>
  );
}

function RateCard({ profile }: { profile: Profile }) {
  const age = rateAge(profile.rate_updated_at, useNow());
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
      <div>
        <p className="text-xl font-bold tabular-nums">$1 = {formatNaira(profile.usd_to_ngn_rate)}</p>
        <p className={age.stale ? "font-semibold text-destructive" : "text-muted-foreground"}>
          Rate set {age.label}
        </p>
      </div>
      <Button asChild variant="outline">
        <Link href="/settings">Update</Link>
      </Button>
    </div>
  );
}
