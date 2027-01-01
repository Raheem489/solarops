"use client";

import { Plus } from "lucide-react";
import Link from "next/link";

import { useNow } from "@/hooks/use-now";
import { useRecentRecords } from "@/hooks/use-records";
import { ListLink, PageHeader } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { formatNaira } from "@/lib/currency";
import { isExpired } from "@/lib/db/quotes";
import { db } from "@/lib/db/schema";
import type { Quote } from "@/types/models";

const HOUR_MS = 60 * 60 * 1000;

export function QuoteList() {
  const quotes = useRecentRecords(db.quotes);
  return (
    <>
      <PageHeader title="Quotes">
        <Button asChild>
          <Link href="/quotes/edit">
            <Plus aria-hidden /> New quote
          </Link>
        </Button>
      </PageHeader>
      {quotes ? <QuoteRows quotes={quotes} /> : <p>Loading…</p>}
    </>
  );
}

export function QuoteRows({ quotes }: { quotes: Quote[] }) {
  const now = useNow();
  if (quotes.length === 0) {
    return <p>No quotes yet.</p>;
  }
  return (
    <ul className="divide-y rounded-lg border">
      {quotes.map((quote) => (
        <ListLink
          key={quote.id}
          href={`/quotes/edit?id=${quote.id}`}
          title={quote.client_name}
          detail={formatNaira(quote.total_ngn)}
          aside={<span className="shrink-0 font-semibold">{statusLabel(quote, now)}</span>}
        />
      ))}
    </ul>
  );
}

export function statusLabel(quote: Quote, now: number): string {
  if (quote.status === "draft") return "Draft";
  if (quote.status === "accepted") return "Accepted";
  return isExpired(quote, now) ? "Expired" : `${timeLeft(quote.valid_until!, now)} left`;
}

export function timeLeft(validUntil: string, now: number): string {
  const ms = Math.max(0, Date.parse(validUntil) - now);
  const hours = Math.floor(ms / HOUR_MS);
  const minutes = Math.floor((ms % HOUR_MS) / 60_000);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}
