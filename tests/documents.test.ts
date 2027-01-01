import "fake-indexeddb/auto";
import Dexie from "dexie";
import { readFileSync } from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";
import { beforeEach, describe, expect, it } from "vitest";

import { needsAttention, summariseQuotes } from "@/lib/attention";
import { formatHours } from "@/lib/dates";
import {
  createGeneralQuote,
  markQuoteAccepted,
  nextQuoteNumber,
  updateDraftQuote,
} from "@/lib/db/quotes";
import { db, SolarOpsDB } from "@/lib/db/schema";
import { DOCUMENT_COLORS, LAYOUTS, NEW_DOCUMENT_SETTINGS } from "@/lib/documentStyle";
import { buildQuotePdf } from "@/lib/pdf/quote-pdf";
import { initials, quoteReference } from "@/lib/text";
import { tradeDefaults } from "@/lib/trades";
import { buildQuoteMessage } from "@/lib/whatsapp";
import type { Handover, Profile, Quote } from "@/types/models";

const font = (weight: string) =>
  readFileSync(`public/fonts/plus-jakarta-sans-${weight}.ttf`).toString("base64");
const fonts = { regular: font("regular"), bold: font("bold") };
const IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAACCAIAAAAfCIEKAAAAEklEQVR4nGP8//8/AxJgYkAFAFoGAwHO7KrkAAAAAElFTkSuQmCC";
const NOW = Date.parse("2027-01-15T12:00:00.000Z");
const ago = (days: number) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();

const profile: Profile = {
  ...NEW_DOCUMENT_SETTINGS,
  ...tradeDefaults(["plumbing"]),
  id: "p",
  created_at: ago(9),
  updated_at: ago(9),
  deleted_at: null,
  sync_status: "synced",
  trades: ["plumbing"],
  company_name: "Bola Plumbing and General Services Nigeria Limited, Ikeja Branch Office",
  logo_url: IMAGE,
  phone: "2348031234567",
  business_address: "12 Allen Avenue, Ikeja",
  license_number: null,
  usd_to_ngn_rate: 0,
  rate_updated_at: ago(9),
  fx_buffer_percentage: 3,
  bank_accounts: [
    { id: "1", bank_name: "First Example", account_number: "0123456789", account_name: "Bola P" },
    { id: "2", bank_name: "Second Example", account_number: "9876543210", account_name: "Bola Q" },
  ],
  signature_data_url: IMAGE,
};
const client = { client_name: "Ada", client_phone: "", site_address: "" };

beforeEach(() => Promise.all([db.quotes.clear(), db.handovers.clear()]));

async function makeQuote(changes: Partial<Quote> = {}): Promise<Quote> {
  const quote = await createGeneralQuote(client, profile);
  return { ...quote, total_ngn: 1000, ...changes };
}

async function pdfText(quote: Quote, style: Partial<Profile> = {}) {
  const blob = buildQuotePdf(quote, { ...profile, ...style }, fonts);
  const pdf = await getDocumentProxy(new Uint8Array(await blob.arrayBuffer()));
  return (await extractText(pdf, { mergePages: true })).text.replace(/\s+/g, " ");
}

describe("quote numbers", () => {
  it("counts up, and continues from a number the artisan chose", async () => {
    const first = await createGeneralQuote(client, profile);
    expect(first.quote_number).toBe("Q-0001");
    await updateDraftQuote(first.id, () => ({ quote_number: "BP/2027/0099" }));
    expect((await createGeneralQuote(client, profile)).quote_number).toBe("BP/2027/0100");
  });

  it("skips numbers in use, and ignores ones without digits at the end", async () => {
    const quote = await createGeneralQuote(client, profile);
    const at = (minute: number) => `2030-01-01T00:0${minute}:00.000Z`;
    await db.quotes.bulkAdd([
      { ...quote, id: "a", quote_number: "Q-0009", created_at: at(1) },
      { ...quote, id: "b", quote_number: "Q-0008", created_at: at(2) },
      { ...quote, id: "c", quote_number: "for Ada", created_at: at(3) },
    ]);
    expect(await nextQuoteNumber()).toBe("Q-0010");
  });

  it("keeps the old reference on quotes made before numbers", () => {
    expect(quoteReference({ id: "60a769d3-xxxx", quote_number: "" })).toBe("Q-60A769D3");
  });
});

describe("document style", () => {
  it.each(LAYOUTS)("prints the same content in the $label layout", async ({ value }) => {
    const text = await pdfText(await makeQuote({ sent_at: ago(1), valid_until: ago(-1) }), {
      document_layout: value,
    });
    for (const part of [
      "Ikeja Branch Office",
      "+2348031234567",
      "Q-0001",
      "First Example, 0123456789",
      "Second Example, 9876543210",
      "For Bola Plumbing",
    ]) {
      expect(text).toContain(part);
    }
  });

  it("never signs a draft, and leaves out bank details that were not given", async () => {
    const text = await pdfText(await makeQuote(), { bank_accounts: [] });
    expect(text).toContain("DRAFT");
    expect(text).not.toContain("For Bola Plumbing");
    expect(text).not.toContain("Pay to");
  });

  it("offers only colours that white text is readable on", () => {
    for (const { value } of DOCUMENT_COLORS) {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(value.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)).toBeGreaterThan(4.5);
    }
  });

  it("puts the number and bank details in the WhatsApp message", async () => {
    const message = buildQuoteMessage(await makeQuote(), profile, ago(-1));
    expect(message).toContain("Quote Q-0001 for Ada");
    expect(message).toContain("Pay to:\nFirst Example, 0123456789, Bola P\nSecond Example");
  });
});

describe("home screen", () => {
  const job = (changes: Partial<Handover>) => ({ client_name: "Ada", ...changes }) as Handover;

  it("lists what to do next, most pressing first", async () => {
    const quotes = [
      await makeQuote({ id: "draft" }),
      await makeQuote({ id: "fresh", status: "sent", sent_at: ago(0.5), valid_until: ago(-6) }),
      await makeQuote({ id: "working", status: "accepted" }),
      await makeQuote({ id: "ready", status: "accepted" }),
      await makeQuote({ id: "silent", status: "sent", sent_at: ago(3), valid_until: ago(-4) }),
      await makeQuote({ id: "expired", status: "sent", sent_at: ago(8), valid_until: ago(1) }),
    ];
    const handovers = [job({ id: "open", quote_id: "working", signed_at: null })];
    const list = needsAttention(quotes, handovers, NOW);
    expect(list.map((i) => [i.id, i.action])).toEqual([
      ["expired", "Revise"],
      ["silent", "Follow up"],
      ["ready", "Start job"],
      ["open", "Get signature"],
      ["draft", "Finish quote"],
    ]);
    expect(list[3].amount).toBe(1000);
    handovers[0].signed_at = ago(0);
    expect(needsAttention(quotes, handovers, NOW).map((i) => i.id)).not.toContain("open");
  });

  it("adds up waiting quotes, and ones accepted this month in Lagos", async () => {
    const sent = { status: "sent", sent_at: ago(1) } as const;
    const quotes = [
      await makeQuote({ ...sent, valid_until: ago(-1), total_ngn: 10 }),
      await makeQuote({ ...sent, valid_until: ago(0.1), total_ngn: 100 }), // expired
      // Still 31 December in UTC, but already January in Lagos.
      await makeQuote({ status: "accepted", accepted_at: "2026-12-31T23:30:00Z", total_ngn: 7 }),
      await makeQuote({ status: "accepted", accepted_at: "2026-12-31T22:30:00Z", total_ngn: 900 }),
    ];
    expect(summariseQuotes(quotes, NOW)).toEqual({
      waitingNgn: 10,
      waitingCount: 1,
      acceptedThisMonthNgn: 7,
    });
  });

  it("records when a quote was accepted", async () => {
    const { id } = await createGeneralQuote(client, profile);
    await markQuoteAccepted(id);
    expect((await db.quotes.get(id))!.accepted_at).not.toBeNull();
  });
});

it("writes names and durations the way people read them", () => {
  expect(["Ada Obi", "ọláṣẹni", " ", "A B C"].map(initials)).toEqual(["AO", "Ọ", "", "AB"]);
  expect([24, 36, 168, 1].map(formatHours)).toEqual(["24 hours", "36 hours", "7 days", "1 hour"]);
});

it("updates a phone from the previous version without changing how its documents look", async () => {
  const old = new Dexie("previous");
  old.version(3).stores({
    profiles: "id, sync_status",
    appliances: "id, category, sync_status",
    load_audits: "id, updated_at, sync_status",
    quotes: "id, audit_id, status, updated_at, sync_status",
    handovers: "id, quote_id, updated_at, sync_status",
    photos: "id, handover_id, sync_status",
    meta: "key",
  });
  await old.table("profiles").add({ id: "p", trades: ["solar"], sync_status: "synced" });
  await old.table("quotes").add({ id: "q", total_ngn: 5, sync_status: "synced" });
  old.close();

  const updated = new SolarOpsDB("previous");
  expect(await updated.profiles.get("p")).toEqual({
    id: "p",
    trades: ["solar"],
    sync_status: "synced",
    document_layout: "classic",
    document_color: "#92400e",
    bank_accounts: [],
    signature_data_url: null,
  });
  expect(await updated.quotes.get("q")).toMatchObject({
    total_ngn: 5,
    quote_number: "",
    accepted_at: null,
    sync_status: "synced",
  });
});
