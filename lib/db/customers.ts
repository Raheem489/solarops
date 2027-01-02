import { createRecord, updateRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { includesText, sameText } from "@/lib/text";
import type { Customer, LoadAudit, Quote, SyncFields } from "@/types/models";

type Draft = Omit<Customer, keyof SyncFields>;
type Client = Pick<LoadAudit, "client_name" | "client_phone" | "site_address">;

/**
 * The phone number identifies a customer. Names alone count only when neither side has a number,
 * because two customers can share a name.
 */
export function sameCustomer(a: Omit<Draft, "address">, b: Omit<Draft, "address">): boolean {
  return a.phone || b.phone ? a.phone === b.phone : sameText(a.name, b.name);
}

/**
 * Saves the client of a new job, or finds the one already saved, and returns the customer's id.
 * Fills in details that were missing, but never replaces any: a job can be at a different site.
 */
export function rememberCustomer(client: Client, chosenId: string | null): Promise<string> {
  return db.transaction("rw", db.customers, async () => {
    const draft = fromClient(client);
    const customers = await db.customers.filter((c) => !c.deleted_at).toArray();
    const known =
      customers.find((c) => c.id === chosenId) ?? customers.find((c) => sameCustomer(c, draft));
    if (!known) return (await createRecord<Customer>(db.customers, draft)).id;
    const missing = {
      ...(!known.phone && draft.phone && { phone: draft.phone }),
      ...(!known.address && draft.address && { address: draft.address }),
    };
    if (Object.keys(missing).length > 0) await updateRecord(db.customers, known.id, missing);
    return known.id;
  });
}

/** Includes quotes made before customers were saved, which have no link. */
export function isCustomersQuote(customer: Customer, quote: Quote): boolean {
  return quote.customer_id
    ? quote.customer_id === customer.id
    : sameCustomer(customer, fromClient(quote));
}

/** Clients of past quotes who are not saved yet, with their latest details. */
export function unsavedCustomers(quotes: Quote[], customers: Customer[]): Draft[] {
  const found: Draft[] = [];
  for (const quote of newestFirst(quotes)) {
    const draft = fromClient(quote);
    if (quote.customer_id || !draft.name) continue;
    if (![...customers, ...found].some((c) => sameCustomer(c, draft))) found.push(draft);
  }
  return found;
}

/** Matches part of a name or phone number; "0803" finds 234803…. */
export function matchesCustomer(customer: Customer, query: string): boolean {
  const digits = query.replace(/\D/g, "").replace(/^0/, "");
  return (
    includesText(customer.name, query) ||
    (digits !== "" && /^[\d\s()+-]+$/.test(query) && customer.phone.includes(digits))
  );
}

function fromClient(client: Client): Draft {
  return {
    name: client.client_name.trim(),
    phone: client.client_phone,
    address: client.site_address.trim(),
  };
}

export function newestFirst<T extends SyncFields>(records: T[]): T[] {
  return [...records].sort((a, b) => b.created_at.localeCompare(a.created_at));
}
