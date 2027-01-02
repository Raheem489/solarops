"use client";

import { Calculator, Palette, Tags, Users } from "lucide-react";
import Link from "next/link";

import { QuoteRows } from "@/components/quotes/quote-list";
import { rateAge } from "@/components/quotes/rate-age";
import { Chip, ListLink, Section } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { useNow } from "@/hooks/use-now";
import { useProfile, useRecentRecords } from "@/hooks/use-records";
import { needsAttention, summariseQuotes } from "@/lib/attention";
import { formatNaira } from "@/lib/currency";
import { db } from "@/lib/db/schema";
import { initials } from "@/lib/text";
import { doesSolar } from "@/lib/trades";
import { cn } from "@/lib/utils";
import type { Profile, Quote } from "@/types/models";

const ATTENTION_LIMIT = 5;
const RECENT_LIMIT = 5;

export function Dashboard() {
  const now = useNow();
  const profile = useProfile();
  const quotes = useRecentRecords(db.quotes);
  const handovers = useRecentRecords(db.handovers);
  if (profile === undefined || !quotes || !handovers) return <p className="pt-6">Loading…</p>;
  if (!profile) return <Welcome />;

  const attention = needsAttention(quotes, handovers, now);
  return (
    <>
      <Hero profile={profile} quotes={quotes} now={now} />
      <QuickActions solar={doesSolar(profile)} />
      {doesSolar(profile) && <RateCard profile={profile} now={now} />}
      {attention.length > 0 && (
        <Section title="Needs your attention">
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {attention.slice(0, ATTENTION_LIMIT).map((item) => (
              <ListLink
                key={item.id}
                href={item.href}
                title={item.client_name}
                detail={item.detail}
                aside={
                  <span className="shrink-0 text-right">
                    {item.amount !== null && (
                      <span className="mb-1 block font-bold tabular-nums">
                        {formatNaira(item.amount)}
                      </span>
                    )}
                    <Chip tone={item.tone}>{item.action}</Chip>
                  </span>
                }
              />
            ))}
          </ul>
          {attention.length > ATTENTION_LIMIT && (
            <p className="mt-2 text-muted-foreground">
              And {attention.length - ATTENTION_LIMIT} more in Quotes and Jobs.
            </p>
          )}
        </Section>
      )}
      <Section title="Recent quotes">
        <QuoteRows quotes={quotes.slice(0, RECENT_LIMIT)} />
      </Section>
    </>
  );
}

/** Its shadow carries the colour to the screen edges, continuing the header above it. */
function HeroBand({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-4 bg-hero px-4 pt-2 pb-6 text-hero-foreground md:pt-6 shadow-[0_0_0_100vmax_var(--hero)] [clip-path:inset(0_-100vmax)]">
      {children}
    </div>
  );
}

function Hero({ profile, quotes, now }: { profile: Profile; quotes: Quote[]; now: number }) {
  const summary = summariseQuotes(quotes, now);
  return (
    <HeroBand>
      <div className="mb-6 flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white font-extrabold text-hero">
          {profile.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local data: URL
            <img src={profile.logo_url} alt="" className="size-full object-contain p-1" />
          ) : (
            initials(profile.company_name)
          )}
        </span>
        <h1 className="min-w-0 truncate text-xl font-bold">{profile.company_name}</h1>
      </div>
      <p className="text-sm">Waiting for clients to answer</p>
      <p className="text-4xl font-extrabold tracking-tight wrap-anywhere tabular-nums">
        {formatNaira(summary.waitingNgn)}
      </p>
      <dl className="mt-4 flex gap-8">
        <div>
          <dt className="text-sm">Quotes waiting</dt>
          <dd className="text-lg font-bold tabular-nums">{summary.waitingCount}</dd>
        </div>
        <div>
          <dt className="text-sm">Accepted this month</dt>
          <dd className="text-lg font-bold tabular-nums">
            {formatNaira(summary.acceptedThisMonthNgn)}
          </dd>
        </div>
      </dl>
    </HeroBand>
  );
}

function Welcome() {
  return (
    <>
      <HeroBand>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight">
          Quotes that look professional, even without network
        </h1>
        <p className="mt-3">
          Price the job, send it on WhatsApp, then get it signed when the work is done.
        </p>
      </HeroBand>
      <Section title="Set up once">
        <p className="mb-4">Choose your trade and add your company details to start quoting.</p>
        <Button asChild size="lg" className="w-full">
          <Link href="/settings">Set up profile</Link>
        </Button>
      </Section>
    </>
  );
}

function QuickActions({ solar }: { solar: boolean }) {
  const actions = [
    ...(solar ? [{ href: "/load-calc", label: "Load audit", icon: Calculator }] : []),
    { href: "/customers", label: "Customers", icon: Users },
    { href: "/prices", label: "Price list", icon: Tags },
    { href: "/settings/documents", label: "My style", icon: Palette },
  ];
  return (
    <ul
      className={cn(
        "mt-4 grid gap-2",
        solar ? "grid-cols-2 min-[360px]:grid-cols-4" : "grid-cols-3",
      )}
    >
      {actions.map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link
            href={href}
            className={cn(
              "flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border bg-card px-1 text-center text-sm font-semibold outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring",
              solar && "text-xs sm:text-sm", // four have to fit across a phone
            )}
          >
            <Icon aria-hidden className="size-6 text-primary" />
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function RateCard({ profile, now }: { profile: Profile; now: number }) {
  const age = rateAge(profile.rate_updated_at, now);
  return (
    <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border bg-card p-4">
      <div>
        <p className="text-lg font-bold tabular-nums">
          $1 = {formatNaira(profile.usd_to_ngn_rate)}
        </p>
        <p
          className={
            age.stale ? "text-sm font-semibold text-destructive" : "text-sm text-muted-foreground"
          }
        >
          Rate set {age.label}
        </p>
      </div>
      <Button asChild variant="outline">
        <Link href="/settings">Update</Link>
      </Button>
    </div>
  );
}
