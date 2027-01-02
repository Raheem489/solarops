import { findPrice } from "@/lib/db/prices";
import { createRecord, updateRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { buildBom, priceQuote } from "@/lib/quoteMath";
import type { BomItem, LoadAudit, Profile, Quote, SyncFields } from "@/types/models";

const DEFAULT_BOS_PERCENTAGE = 15;
const DEFAULT_GRID_HOURS = 6;

type QuoteInputs = Omit<Quote, keyof SyncFields | "total_ngn">;

export async function getProfile(): Promise<Profile | null> {
  const profiles = await db.profiles.filter((p) => !p.deleted_at).toArray();
  // Two devices set up before their first sync each have one; both then settle on the latest.
  return profiles.sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null;
}

/** Continues from the newest numbered quote, so changing one to "BP-0042" makes the next BP-0043. */
export async function nextQuoteNumber(): Promise<string> {
  const quotes = await db.quotes.toArray();
  quotes.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const used = new Set(quotes.map((q) => q.quote_number));
  const latest = quotes.find((q) => /\d$/.test(q.quote_number));
  const [, prefix, digits] = latest?.quote_number.match(/^(.*?)(\d+)$/) ?? ["", "Q-", "0000"];
  for (let next = BigInt(digits) + BigInt(1); ; next++) {
    const number = prefix + String(next).padStart(digits.length, "0");
    if (!used.has(number)) return number;
  }
}

/** Prices start from the price list, then the last quote with the same item, and are otherwise 0. */
export async function createQuoteFromAudit(audit: LoadAudit, profile: Profile): Promise<Quote> {
  const previous = (await db.quotes.orderBy("updated_at").reverse().toArray()).filter(
    (q) => !q.deleted_at && q.job_type === "solar",
  );
  const pastItems = previous.flatMap((q) => q.items);
  const saved = await db.price_items.filter((p) => !p.deleted_at).toArray();
  const items = buildBom(audit.sizing, audit.battery_chemistry).map((spec): BomItem => {
    const last =
      findPrice(saved, { description: spec.description, labour: false }) ??
      pastItems.find((i) => i.description === spec.description && i.unit_price > 0);
    return {
      ...spec,
      id: crypto.randomUUID(),
      unit_price: last?.unit_price ?? 0,
      currency: last?.currency ?? "USD",
    };
  });

  return createRecord(
    db.quotes,
    withTotal({
      quote_number: await nextQuoteNumber(),
      job_type: "solar",
      customer_id: audit.customer_id,
      audit_id: audit.id,
      job_description: "",
      site_address: audit.site_address,
      status: "draft",
      client_name: audit.client_name,
      client_phone: audit.client_phone,
      loads: audit.items,
      autonomy_hours: audit.autonomy_hours,
      items,
      usd_to_ngn_rate: profile.usd_to_ngn_rate,
      fx_buffer_percentage: profile.fx_buffer_percentage,
      bos_percentage: previous[0]?.bos_percentage ?? DEFAULT_BOS_PERCENTAGE,
      weekly_fuel_spend_ngn: 0,
      grid_hours_per_day: DEFAULT_GRID_HOURS,
      payment_milestones: profile.default_payment_milestones,
      sent_at: null,
      valid_until: null,
      accepted_at: null,
    }),
  );
}

/** For work that needs no load audit. Labour is priced as its own lines, not as a percentage. */
export async function createGeneralQuote(
  client: Pick<Quote, "client_name" | "client_phone" | "site_address"> &
    Partial<Pick<Quote, "job_description" | "customer_id">>,
  profile: Profile,
): Promise<Quote> {
  return createRecord(
    db.quotes,
    withTotal({
      job_description: "",
      customer_id: null,
      ...client,
      quote_number: await nextQuoteNumber(),
      job_type: "general",
      audit_id: null,
      status: "draft",
      loads: [],
      autonomy_hours: 0,
      items: [],
      usd_to_ngn_rate: profile.usd_to_ngn_rate,
      fx_buffer_percentage: profile.fx_buffer_percentage,
      bos_percentage: 0,
      weekly_fuel_spend_ngn: 0,
      grid_hours_per_day: 0,
      payment_milestones: profile.default_payment_milestones,
      sent_at: null,
      valid_until: null,
      accepted_at: null,
    }),
  );
}

/** Only drafts can be edited: a sent quote must stay exactly as the client saw it. */
export function updateDraftQuote(
  id: string,
  change: (current: Quote) => Partial<QuoteInputs>,
): Promise<void> {
  return updateRecord(db.quotes, id, (current) =>
    current.status === "draft" ? withTotal({ ...current, ...change(current) }) : {},
  );
}

export function markQuoteSent(id: string, validUntil: string): Promise<void> {
  return updateRecord(db.quotes, id, {
    status: "sent",
    sent_at: new Date().toISOString(),
    valid_until: validUntil,
  });
}

export function markQuoteAccepted(id: string): Promise<void> {
  return updateRecord(db.quotes, id, {
    status: "accepted",
    accepted_at: new Date().toISOString(),
  });
}

/** Reopens a quote at the current exchange rate and buffer. */
export function reviseQuote(id: string, profile: Profile): Promise<void> {
  return updateRecord(db.quotes, id, (current) =>
    withTotal({
      ...current,
      status: "draft",
      sent_at: null,
      valid_until: null,
      // The profile may have no rate, when only this quote needed one.
      usd_to_ngn_rate: profile.usd_to_ngn_rate || current.usd_to_ngn_rate,
      fx_buffer_percentage: profile.fx_buffer_percentage,
    }),
  );
}

/** Whether the exchange rate affects this quote. */
export function usesDollars(quote: Pick<Quote, "job_type" | "items">): boolean {
  return quote.job_type === "solar" || quote.items.some((i) => i.currency === "USD");
}

export function isExpired(quote: Pick<Quote, "status" | "valid_until">, now: number): boolean {
  return (
    quote.status === "sent" && quote.valid_until !== null && Date.parse(quote.valid_until) <= now
  );
}

/** What still has to be fixed before a client may see this quote. */
export function quoteProblems(quote: Quote): string[] {
  const problems: string[] = [];
  if (!quote.client_name.trim()) problems.push("Enter the client's name.");
  if (quote.job_type === "general" && !quote.job_description.trim()) {
    problems.push("Describe the work to be done.");
  }
  if (usesDollars(quote) && quote.usd_to_ngn_rate <= 0) problems.push("Enter the naira rate.");
  if (quote.items.length === 0) problems.push("Add at least one item.");
  if (quote.items.some((i) => !i.description.trim())) problems.push("Describe every item.");
  const unpriced = quote.items.filter((i) => i.unit_price <= 0).length;
  if (unpriced > 0) problems.push(`Enter a price for ${unpriced} item${unpriced > 1 ? "s" : ""}.`);
  return problems;
}

function withTotal<T extends QuoteInputs>(quote: T) {
  return { ...quote, total_ngn: priceQuote(quote).totalNgn };
}
