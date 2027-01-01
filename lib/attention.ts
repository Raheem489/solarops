import { isExpired } from "@/lib/db/quotes";
import type { Handover, Quote } from "@/types/models";

const DAY_MS = 24 * 60 * 60 * 1000;

export type Tone = "neutral" | "warning" | "danger" | "success";

export interface AttentionItem {
  id: string;
  href: string;
  client_name: string;
  detail: string;
  amount: number | null;
  action: string;
  tone: Tone;
}

/** What the artisan should do next, most pressing first. */
export function needsAttention(
  quotes: Quote[],
  handovers: Handover[],
  now: number,
): AttentionItem[] {
  const started = new Set(handovers.map((h) => h.quote_id));
  const expired: AttentionItem[] = [];
  const unanswered: AttentionItem[] = [];
  const unstarted: AttentionItem[] = [];
  const drafts: AttentionItem[] = [];

  for (const quote of quotes) {
    const item = {
      id: quote.id,
      href: `/quotes/edit?id=${quote.id}`,
      client_name: quote.client_name,
      amount: quote.total_ngn,
    };
    if (quote.status === "draft") {
      drafts.push({ ...item, detail: "Not sent yet", action: "Finish quote", tone: "neutral" });
    } else if (quote.status === "accepted") {
      if (started.has(quote.id)) continue;
      unstarted.push({ ...item, detail: "Quote accepted", action: "Start job", tone: "success" });
    } else if (isExpired(quote, now)) {
      expired.push({ ...item, detail: "Quote expired", action: "Revise", tone: "danger" });
    } else {
      const days = Math.floor((now - Date.parse(quote.sent_at!)) / DAY_MS);
      if (days < 1) continue; // give the client a day to reply
      const detail = `Sent ${days} day${days > 1 ? "s" : ""} ago`;
      unanswered.push({ ...item, detail, action: "Follow up", tone: "warning" });
    }
  }

  const unsigned = handovers
    .filter((h) => !h.signed_at)
    .map((h): AttentionItem => ({
      id: h.id,
      href: `/handovers/edit?id=${h.id}`,
      client_name: h.client_name,
      detail: "Job in progress",
      amount: quotes.find((q) => q.id === h.quote_id)?.total_ngn ?? null,
      action: "Get signature",
      tone: "warning",
    }));
  return [...expired, ...unanswered, ...unstarted, ...unsigned, ...drafts];
}

export interface QuoteSummary {
  waitingNgn: number;
  waitingCount: number;
  acceptedThisMonthNgn: number;
}

export function summariseQuotes(quotes: Quote[], now: number): QuoteSummary {
  const waiting = quotes.filter((q) => q.status === "sent" && !isExpired(q, now));
  const month = lagosMonth(now);
  const accepted = quotes.filter(
    (q) =>
      q.status === "accepted" &&
      // Quotes accepted before the date was recorded have not changed since.
      lagosMonth(Date.parse(q.accepted_at ?? q.updated_at)) === month,
  );
  return {
    waitingNgn: total(waiting),
    waitingCount: waiting.length,
    acceptedThisMonthNgn: total(accepted),
  };
}

function total(quotes: Quote[]): number {
  return quotes.reduce((sum, quote) => sum + quote.total_ngn, 0);
}

function lagosMonth(time: number): string {
  return new Date(time).toLocaleDateString("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
  });
}
