"use client";

import { Plus } from "lucide-react";
import Link from "next/link";

import { useNow } from "@/hooks/use-now";
import { useRecentRecords } from "@/hooks/use-records";
import { Chip, ListLink, PageHeader } from "@/components/shell/page-parts";
import { Button } from "@/components/ui/button";
import { formatNaira } from "@/lib/currency";
import { isExpired } from "@/lib/db/quotes";
import { db } from "@/lib/db/schema";
import { quoteReference } from "@/lib/text";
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
    <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
      {quotes.map((quote) => (
        <ListLink
          key={quote.id}
          href={`/quotes/edit?id=${quote.id}`}
          title={quote.client_name}
          detail={quoteReference(quote)}
          aside={
            <span className="shrink-0 text-right">
              <span className="mb-1 block font-bold tabular-nums">
                {formatNaira(quote.total_ngn)}
              </span>
              <QuoteStatusChip quote={quote} now={now} />
            </span>
          }
        />
      ))}
    </ul>
  );
}

export function QuoteStatusChip({ quote, now }: { quote: Quote; now: number }) {
  if (quote.status === "draft") return <Chip tone="neutral">Draft</Chip>;
  if (quote.status === "accepted") return <Chip tone="success">Accepted</Chip>;
  if (isExpired(quote, now)) return <Chip tone="danger">Expired</Chip>;
  return <Chip tone="warning">Sent, {timeLeft(quote.valid_until!, now)} left</Chip>;
}

function timeLeft(validUntil: string, now: number): string {
  const ms = Math.max(0, Date.parse(validUntil) - now);
  const hours = Math.floor(ms / HOUR_MS);
  const minutes = Math.floor((ms % HOUR_MS) / 60_000);
  if (hours >= 48) return `${Math.floor(hours / 24)} days`;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}
