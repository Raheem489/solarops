import "fake-indexeddb/auto";
import Dexie from "dexie";
import { beforeEach, describe, expect, it } from "vitest";

import { createAudit, updateAudit } from "@/lib/db/audits";
import {
  isCustomersQuote,
  matchesCustomer,
  rememberCustomer,
  unsavedCustomers,
} from "@/lib/db/customers";
import { savePrice, unsavedPrices } from "@/lib/db/prices";
import { createQuoteFromAudit } from "@/lib/db/quotes";
import { softDeleteRecord } from "@/lib/db/records";
import { db, SolarOpsDB } from "@/lib/db/schema";
import { formatPrice } from "@/lib/currency";
import { localPhone, toWhatsAppNumber } from "@/lib/phone";
import { includesText } from "@/lib/text";
import type { LoadItem } from "@/lib/solarMath";
import type { BomItem, Customer, Profile, Quote } from "@/types/models";

const FAN = {
  appliance_id: "fan",
  name: "Fan",
  quantity: 2,
  running_watts: 75,
  surge_watts: 75,
  day_hours: 6,
  night_hours: 6,
} satisfies LoadItem;
const ADA = "2348031234567";
const client = (client_name: string, client_phone = "", site_address = "") => ({
  client_name,
  client_phone,
  site_address,
});
const customer = async (id: string) => (await db.customers.get(id))!;
const quote = (fields: Partial<Quote>, day = 1) =>
  ({
    ...client("Ada", ADA),
    customer_id: null,
    items: [],
    created_at: `2027-01-0${day}T00:00:00Z`,
    ...fields,
  }) as unknown as Quote;
const item = (description: string, unit_price: number, category = "other") =>
  ({ description, unit_price, category, currency: "NGN" }) as BomItem;

beforeEach(() => Promise.all([db.customers, db.price_items, db.quotes].map((t) => t.clear())));

describe("customers", () => {
  it("saves a client once, and only fills in what was missing", async () => {
    const id = await rememberCustomer(client("Ada Obi", ADA), null);
    expect(await rememberCustomer(client("Ada", ADA, "Ikeja"), null)).toBe(id);
    expect(await rememberCustomer(client("Ada", ADA, "Lekki"), null)).toBe(id);
    expect(await customer(id)).toMatchObject({ name: "Ada Obi", address: "Ikeja" });
    expect(await db.customers.count()).toBe(1);
  });

  it("keeps people with the same name apart when one has a number", async () => {
    const plain = await rememberCustomer(client("Musa"), null);
    expect(await rememberCustomer(client(" musa "), null)).toBe(plain);
    expect(await rememberCustomer(client("Musa", ADA), null)).not.toBe(plain);
    expect((await customer(plain)).phone).toBe("");
  });

  it("uses the chosen customer, but not a deleted one", async () => {
    const id = await rememberCustomer(client("Musa"), null);
    expect(await rememberCustomer(client("Musa", ADA), id)).toBe(id);
    expect((await customer(id)).phone).toBe(ADA);
    await softDeleteRecord(db.customers, id);
    expect(await rememberCustomer(client("Musa", ADA), id)).not.toBe(id);
  });

  it("finds a customer by part of a name or number", async () => {
    const ada = await customer(await rememberCustomer(client("Adá Obi", ADA), null));
    for (const query of ["", "obi ada", "0803", "803 123", "+234 803"]) {
      expect(matchesCustomer(ada, query), query).toBe(true);
    }
    for (const query of ["bola", "0805", "Flat 3"]) {
      expect(matchesCustomer(ada, query), query).toBe(false);
    }
  });

  it("links quotes by id, and older ones by their details", () => {
    const ada = { id: "1", name: "Ada", phone: ADA } as Customer;
    expect(isCustomersQuote(ada, quote({ customer_id: "1", client_phone: "" }))).toBe(true);
    expect(isCustomersQuote(ada, quote({ customer_id: "2" }))).toBe(false);
    expect(isCustomersQuote(ada, quote({}))).toBe(true);
    expect(isCustomersQuote(ada, quote({ client_phone: "" }))).toBe(false);
  });

  it("offers clients of older quotes once, with their latest details", () => {
    const quotes = [
      quote({ site_address: "Old" }, 1),
      quote({ site_address: "New" }, 3),
      quote(client("Musa"), 2),
      quote({ ...client("Linked"), customer_id: "9" }, 4),
    ];
    expect(unsavedCustomers(quotes, [])).toEqual([
      { name: "Ada", phone: ADA, address: "New" },
      { name: "Musa", phone: "", address: "" },
    ]);
    expect(unsavedCustomers(quotes, [{ name: "A", phone: ADA } as Customer])).toHaveLength(1);
  });
});

describe("price list", () => {
  it("keeps one price for each item, with labour separate", async () => {
    const pipe = { description: "PVC pipe", labour: false, currency: "NGN" } as const;
    await savePrice({ ...pipe, unit_price: 1000 });
    await savePrice({ ...pipe, description: "pvc  PIPE", unit_price: 1200 });
    await savePrice({ ...pipe, labour: true, unit_price: 500 });
    const prices = await db.price_items.toArray();
    expect(prices.map((p) => p.unit_price).sort()).toEqual([1200, 500]);
  });

  it("offers priced items from past quotes at their latest price", () => {
    const quotes = [
      quote({ items: [item("Pipe", 1), item("Valve", 2), item("Free", 0), item("", 5)] }, 1),
      quote({ items: [item("Pipe", 9), item("Pipe", 4, "labour")] }, 2),
    ];
    expect(unsavedPrices(quotes, []).map((p) => [p.description, p.unit_price, p.labour])).toEqual([
      ["Pipe", 9, false],
      ["Pipe", 4, true],
      ["Valve", 2, false],
    ]);
  });

  it("prices a new solar quote, which keeps the customer of its load audit", async () => {
    const { id } = await createAudit({ ...client("Ada"), customer_id: "c1" });
    await updateAudit(id, () => ({ items: [FAN] }));
    const audit = (await db.load_audits.get(id))!;
    const profile = { usd_to_ngn_rate: 1500, fx_buffer_percentage: 3 } as Profile;
    const first = await createQuoteFromAudit(audit, profile);
    const { description } = first.items[0];
    await savePrice({ description, labour: false, unit_price: 750, currency: "NGN" });
    const second = await createQuoteFromAudit(audit, profile);
    expect(first.items[0].unit_price).toBe(0);
    expect(second.items[0]).toMatchObject({ unit_price: 750, currency: "NGN" });
    expect(second.customer_id).toBe("c1");
  });
});

it("finds words in any order, and writes phone numbers the usual way", () => {
  expect(includesText("PVC pipe, per metre", "pipe pvc")).toBe(true);
  expect(includesText("PVC pipe", "copper pipe")).toBe(false);
  for (const number of [ADA, "447700900123"]) {
    expect(toWhatsAppNumber(localPhone(number))).toBe(number);
  }
  expect([localPhone(ADA), localPhone("")]).toEqual(["0803 123 4567", ""]);
  expect(formatPrice({ unit_price: 1250.5, currency: "USD" })).toBe("$1,250.5");
});

it("updates a phone from the previous version without uploading its records again", async () => {
  const old = new Dexie("previous");
  old.version(4).stores({
    profiles: "id, sync_status",
    appliances: "id, category, sync_status",
    load_audits: "id, updated_at, sync_status",
    quotes: "id, audit_id, status, updated_at, sync_status",
    handovers: "id, quote_id, updated_at, sync_status",
    photos: "id, handover_id, sync_status",
    meta: "key",
  });
  await old.table("quotes").add({ id: "q", sync_status: "synced" });
  await old.table("quotes").add({ id: "r", sync_status: "synced", customer_id: "c" });
  await old.table("load_audits").add({ id: "a", sync_status: "synced" });
  old.close();
  const updated = new SolarOpsDB("previous");
  const unlinked = { customer_id: null, sync_status: "synced" };
  expect(await updated.quotes.get("q")).toEqual({ id: "q", ...unlinked });
  expect(await updated.load_audits.get("a")).toEqual({ id: "a", ...unlinked });
  expect((await updated.quotes.get("r"))?.customer_id).toBe("c");
  expect(await updated.customers.count()).toBe(0);
});
