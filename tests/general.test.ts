import "fake-indexeddb/auto";
import Dexie from "dexie";
import { readFileSync } from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";
import { beforeEach, describe, expect, it } from "vitest";

import { createAudit, updateAudit } from "@/lib/db/audits";
import {
  handoverProblems,
  handoverReminders,
  newEquipment,
  openHandover,
  signHandover,
  updateHandover,
} from "@/lib/db/handovers";
import {
  createGeneralQuote,
  createQuoteFromAudit,
  quoteProblems,
  reviseQuote,
  updateDraftQuote,
} from "@/lib/db/quotes";
import { createRecord } from "@/lib/db/records";
import { db, SolarOpsDB } from "@/lib/db/schema";
import { handoverTerms } from "@/lib/handoverTerms";
import { buildHandoverPdf } from "@/lib/pdf/handover-pdf";
import { buildQuotePdf } from "@/lib/pdf/quote-pdf";
import { priceQuote } from "@/lib/quoteMath";
import { tradeDefaults } from "@/lib/trades";
import { buildQuoteMessage } from "@/lib/whatsapp";
import { NEW_DOCUMENT_SETTINGS } from "@/lib/documentStyle";
import type { BomItem, Profile, Quote } from "@/types/models";

const font = (weight: string) =>
  readFileSync(`public/fonts/plus-jakarta-sans-${weight}.ttf`).toString("base64");
const fonts = { regular: font("regular"), bold: font("bold") };
const SIGNATURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAACCAIAAAAfCIEKAAAAEklEQVR4nGP8//8/AxJgYkAFAFoGAwHO7KrkAAAAAElFTkSuQmCC";
const DEADLINE = "2026-12-31T12:00:00.000Z";
const SOLAR_WORDS = /solar|generator|inverter|appliance|dollar|overload|battery/i;

const line = (changes: Partial<BomItem>): BomItem => ({
  id: crypto.randomUUID(),
  category: "other",
  description: "Floor tiles",
  quantity: 1,
  unit_price: 1000,
  currency: "NGN",
  ...changes,
});

let profile: Profile;

beforeEach(async () => {
  await Promise.all(
    [db.profiles, db.load_audits, db.quotes, db.handovers, db.photos].map((t) => t.clear()),
  );
  profile = await createRecord<Profile>(db.profiles, {
    ...NEW_DOCUMENT_SETTINGS,
    trades: ["tiling"],
    company_name: "Ade Tiles",
    logo_url: null,
    phone: "2348031234567",
    business_address: "Ikeja",
    license_number: null,
    usd_to_ngn_rate: 0,
    rate_updated_at: DEADLINE,
    fx_buffer_percentage: 3,
    ...tradeDefaults(["tiling"]),
  });
});

async function tilingQuote(): Promise<Quote> {
  const { id } = await createGeneralQuote(
    { client_name: "Ada", client_phone: "", site_address: "12 Allen Avenue" },
    profile,
  );
  await updateDraftQuote(id, () => ({
    job_description: "Tile the sitting room",
    items: [
      line({ quantity: 42.5, unit_price: 7500 }),
      line({
        category: "labour",
        description: "Tiling, per square metre",
        quantity: 42.5,
        unit_price: 2333,
      }),
    ],
  }));
  return (await db.quotes.get(id))!;
}

async function pdfText(blob: Blob) {
  const pdf = await getDocumentProxy(new Uint8Array(await blob.arrayBuffer()));
  return (await extractText(pdf, { mergePages: true })).text.replace(/\s+/g, " ");
}

describe("general quote", () => {
  it("prices fractions of a unit in whole naira, with labour separate", async () => {
    const quote = await tilingQuote();
    const pricing = priceQuote(quote);
    expect(pricing).toMatchObject({ equipmentNgn: 318_750, labourNgn: 99_153, bosNgn: 0 });
    expect(quote.total_ngn).toBe(417_903);
  });

  it("needs a description, items and prices, but a dollar rate only for dollar items", async () => {
    const { id } = await createGeneralQuote(
      { client_name: "Ada", client_phone: "", site_address: "" },
      profile,
    );
    expect(quoteProblems((await db.quotes.get(id))!)).toEqual([
      "Describe the work to be done.",
      "Add at least one item.",
    ]);
    const quote = await tilingQuote();
    expect(quoteProblems(quote)).toEqual([]);
    const imported = { ...quote, items: [line({ currency: "USD" })] };
    expect(quoteProblems(imported)).toEqual(["Enter the naira rate."]);
  });

  it("keeps a rate typed on the quote when the profile has none", async () => {
    const { id } = await tilingQuote();
    await updateDraftQuote(id, () => ({ usd_to_ngn_rate: 1500 }));
    await reviseQuote(id, profile);
    expect((await db.quotes.get(id))!.usd_to_ngn_rate).toBe(1500);
  });

  it("does not change the installation percentage of the next solar quote", async () => {
    await tilingQuote();
    const { id } = await createAudit({ client_name: "B", client_phone: "", site_address: "" });
    const item = {
      appliance_id: "x",
      name: "TV",
      running_watts: 100,
      surge_watts: 100,
      quantity: 1,
      day_hours: 1,
      night_hours: 1,
    };
    await updateAudit(id, () => ({ items: [item] }));
    const solar = await createQuoteFromAudit((await db.load_audits.get(id))!, profile);
    expect(solar).toMatchObject({ job_type: "solar", bos_percentage: 15 });
  });

  it("sends a message and PDF with no solar wording", async () => {
    const quote = { ...(await tilingQuote()), valid_until: DEADLINE };
    const message = buildQuoteMessage(quote, profile, DEADLINE);
    expect(message).toContain("Tile the sitting room");
    expect(message).toContain("*Materials: ₦318,750*\n• 42.5 x Floor tiles");
    expect(message).toContain("*Labour: ₦99,153*");
    expect(message).toContain("*Total: ₦417,903*");
    expect(message).not.toMatch(SOLAR_WORDS);

    const text = await pdfText(buildQuotePdf(quote, profile, fonts));
    for (const part of [
      "Tile the sitting room",
      "12 Allen Avenue",
      "₦318,750",
      "₦99,153",
      "₦417,903",
    ]) {
      expect(text).toContain(part);
    }
    expect(text).not.toMatch(SOLAR_WORDS);
  });
});

describe("general handover", () => {
  it("carries the job over, and certifies it with no solar wording", async () => {
    const quote = await tilingQuote();
    const { id } = await openHandover(quote);
    const opened = (await db.handovers.get(id))!;
    expect(opened).toMatchObject({
      job_type: "general",
      job_description: "Tile the sitting room",
      site_address: "12 Allen Avenue",
      equipment: [],
    });
    expect(handoverProblems(opened)).toEqual([]);
    expect(handoverReminders(opened, 1)).toEqual(["Some site photos are missing."]);
    expect(handoverReminders(opened, 2)).toEqual([]);

    await signHandover(id, { signed_by: "Ada Obi", signature_data_url: SIGNATURE });
    const text = await pdfText(buildHandoverPdf((await db.handovers.get(id))!, profile, fonts));
    for (const part of [
      "Job completion certificate",
      "Tile the sitting room",
      "3 months",
      "Ada Obi",
    ]) {
      expect(text).toContain(part);
    }
    expect(text).not.toMatch(SOLAR_WORDS);
  });

  it("requires a name for each installed item, and a description of the work", async () => {
    const { id } = await openHandover(await tilingQuote());
    await updateHandover(id, () => ({ equipment: [newEquipment()], job_description: " " }));
    expect(handoverProblems((await db.handovers.get(id))!)).toEqual([
      "Describe the work done.",
      "Name every installed item.",
    ]);
  });

  it("does not promise a warranty of 0 months", () => {
    const terms = handoverTerms({
      job_type: "general",
      approved_loads: [],
      workmanship_warranty_months: 0,
    }).join(" ");
    expect(terms).toContain("No workmanship warranty");
    expect(terms).not.toContain("0 months");
  });
});

it("updates a phone with solar records without losing them or uploading them again", async () => {
  const old = new Dexie("old-phone");
  old.version(2).stores({
    profiles: "id, sync_status",
    appliances: "id, category, sync_status",
    load_audits: "id, updated_at, sync_status",
    quotes: "id, audit_id, status, updated_at, sync_status",
    handovers: "id, quote_id, updated_at, sync_status",
    photos: "id, handover_id, sync_status",
    meta: "key",
  });
  await old.table("profiles").add({ id: "p", company_name: "Bright", sync_status: "synced" });
  await old.table("quotes").add({ id: "q", audit_id: "a", total_ngn: 5, sync_status: "synced" });
  await old.table("handovers").add({ id: "h", quote_id: "q", sync_status: "pending" });
  old.close();

  const updated = new SolarOpsDB("old-phone");
  expect(await updated.profiles.get("p")).toMatchObject({
    company_name: "Bright",
    trades: ["solar"],
    sync_status: "synced",
  });
  expect(await updated.quotes.get("q")).toMatchObject({
    job_type: "solar",
    audit_id: "a",
    total_ngn: 5,
    sync_status: "synced",
  });
  expect(await updated.handovers.get("h")).toMatchObject({
    job_type: "solar",
    sync_status: "pending",
  });
});
