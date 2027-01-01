"use client";

import { Plus } from "lucide-react";
import Link from "next/link";

import { QuoteRows } from "@/components/quotes/quote-list";
import { rateAge } from "@/components/quotes/rate-age";
import { ProfileNeeded } from "@/components/settings/profile-needed";
import { PageHeader, Section } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useNow } from "@/hooks/use-now";
import { useProfile, useRecentRecords } from "@/hooks/use-records";
import { formatNaira } from "@/lib/currency";
import { db } from "@/lib/db/schema";
import { doesSolar } from "@/lib/trades";
import type { Profile } from "@/types/models";

export function Dashboard() {
  const profile = useProfile();
  const quotes = useRecentRecords(db.quotes, 5);
  if (profile === undefined || !quotes) return <p>Loading…</p>;
  const solar = doesSolar(profile);

  return (
    <>
      <PageHeader title={profile?.company_name ?? "Welcome"} />
      {profile ? (
        <div className="space-y-4">
          {profile.usd_to_ngn_rate > 0 && <RateCard profile={profile} />}
          {solar && (
            <Button asChild size="lg" className="w-full">
              <Link href="/load-calc/edit">
                <Plus aria-hidden /> New load audit
              </Link>
            </Button>
          )}
          <Button asChild size="lg" variant={solar ? "outline" : "default"} className="w-full">
            <Link href="/quotes/edit">
              <Plus aria-hidden /> New quote
            </Link>
          </Button>
        </div>
      ) : (
        <ProfileNeeded text="Choose your trade and add your company details to start quoting." />
      )}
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
