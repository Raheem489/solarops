import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";
import { beforeEach, describe, expect, it } from "vitest";

import { addMonths } from "@/lib/dates";
import {
  deleteHandover,
  getPhotos,
  handoverProblems,
  matchesSearch,
  openHandover,
  reopenHandover,
  savePhoto,
  signHandover,
  updateHandover,
} from "@/lib/db/handovers";
import { createRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { buildHandoverPdf } from "@/lib/pdf/handover-pdf";
import { buildQuotePdf } from "@/lib/pdf/quote-pdf";
import { safeFileName } from "@/lib/text";
import { NEW_DOCUMENT_SETTINGS } from "@/lib/documentStyle";
import type { Handover, Profile, Quote } from "@/types/models";

const font = (weight: string) =>
  readFileSync(`public/fonts/plus-jakarta-sans-${weight}.ttf`).toString("base64");
const fonts = { regular: font("regular"), bold: font("bold") };
const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
/** Same 5:2 shape as the signature pad. */
const SIGNATURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAACCAIAAAAfCIEKAAAAEklEQVR4nGP8//8/AxJgYkAFAFoGAwHO7KrkAAAAAElFTkSuQmCC";

let profile: Profile;
let quote: Quote;

beforeEach(async () => {
  await Promise.all([
    db.profiles.clear(),
    db.quotes.clear(),
    db.handovers.clear(),
    db.photos.clear(),
  ]);
  profile = await createRecord<Profile>(db.profiles, {
    ...NEW_DOCUMENT_SETTINGS,
    trades: ["solar"],
    company_name: "Bright Solar",
    logo_url: PIXEL,
    phone: "2348031234567",
    business_address: "Ìbàdàn",
    license_number: "COREN 123",
    usd_to_ngn_rate: 1637,
    rate_updated_at: "2026-12-30T00:00:00.000Z",
    fx_buffer_percentage: 7,
    quote_validity_hours: 24,
    default_payment_milestones: "",
  });
  quote = await createRecord<Quote>(db.quotes, {
    quote_number: "",
    accepted_at: null,
    job_type: "solar",
    customer_id: null,
    audit_id: "none",
    job_description: "",
    site_address: "",
    status: "accepted",
    client_name: "Ọláṣẹni Ɓala 😀",
    client_phone: "",
    loads: [
      {
        appliance_id: "tv",
        name: "LED TV",
        running_watts: 120,
        surge_watts: 120,
        quantity: 2,
        day_hours: 1,
        night_hours: 1,
      },
    ],
    autonomy_hours: 12,
    items: [
      {
        id: "a",
        category: "inverter",
        description: "5kVA inverter",
        quantity: 1,
        unit_price: 700,
        currency: "USD",
      },
      {
        id: "b",
        category: "battery",
        description: "5.12kWh battery",
        quantity: 2,
        unit_price: 950,
        currency: "USD",
      },
      {
        id: "c",
        category: "panel",
        description: "550W panel",
        quantity: 2,
        unit_price: 90000,
        currency: "NGN",
      },
      {
        id: "d",
        category: "other",
        description: "Earth rod",
        quantity: 1,
        unit_price: 5000,
        currency: "NGN",
      },
    ],
    usd_to_ngn_rate: 1637,
    fx_buffer_percentage: 7,
    bos_percentage: 10,
    total_ngn: 0,
    weekly_fuel_spend_ngn: 50000,
    grid_hours_per_day: 6,
    payment_milestones: "70% upfront",
    sent_at: "2026-12-30T12:00:00.000Z",
    valid_until: "2026-12-31T12:00:00.000Z",
  });
});

const get = async (id: string) => (await db.handovers.get(id))!;

async function readyHandover(): Promise<Handover> {
  const { id } = await openHandover(quote);
  await updateHandover(id, (h) => ({
    equipment: h.equipment.map((e) => ({
      ...e,
      supplier_name: "Alaba Power",
      serial_numbers: e.serial_numbers.map((_, i) =>
        e.category === "panel" ? "" : `${e.id}-00${i}`,
      ),
    })),
  }));
  return get(id);
}

async function pdfText(blob: Blob) {
  const pdf = await getDocumentProxy(new Uint8Array(await blob.arrayBuffer()));
  const { text, totalPages } = await extractText(pdf, { mergePages: true });
  return { text: text.replace(/\s+/g, " "), totalPages };
}

describe("handover", () => {
  it("opens once per quote, with one serial per unit and no serials for sundries", async () => {
    const [first, second] = await Promise.all([openHandover(quote), openHandover(quote)]);
    expect(second.id).toBe(first.id);
    expect(first.equipment.map((e) => e.serial_numbers.length)).toEqual([1, 2, 2]);
  });

  it("needs inverter and battery serials, without repeats; panels are optional", async () => {
    const { id } = await openHandover(quote);
    expect(handoverProblems(await get(id))).toHaveLength(2);
    const ready = await readyHandover();
    expect(handoverProblems(ready)).toEqual([]);
    ready.equipment[1].serial_numbers = ["x1", " X1 "];
    expect(handoverProblems(ready)).toEqual(["Serial number X1 is entered twice."]);
  });

  it("locks when signed, keeping the agreed wording, until reopened", async () => {
    const { id } = await readyHandover();
    await signHandover(id, { signed_by: "Ada", signature_data_url: SIGNATURE });
    await updateHandover(id, () => ({ workmanship_warranty_months: 99 }));
    const signed = await get(id);
    expect(signed.workmanship_warranty_months).toBe(12);
    expect(signed.signed_terms?.join()).toMatch(/240 W.*pressing irons.*12 months/);

    await reopenHandover(id);
    expect(await get(id)).toMatchObject({ signed_at: null, signature_data_url: null });
  });

  it("replaces a retaken photo, and deletes photos with the handover", async () => {
    const { id } = await openHandover(quote);
    await savePhoto(id, "inverter", new Blob(["old"]));
    await savePhoto(id, "inverter", new Blob(["new"]));
    await savePhoto(id, "db_box", new Blob(["db"]));
    expect(await getPhotos(id)).toHaveLength(2);
    await deleteHandover(id);
    expect(await getPhotos(id)).toHaveLength(0);
  });

  it("is found by part of a serial number, supplier or client", async () => {
    const handover = await readyHandover();
    expect(matchesSearch(handover, "B-001")).toBe(true);
    expect(matchesSearch(handover, "alaba")).toBe(true);
    expect(matchesSearch(handover, "ọláṣẹni")).toBe(true);
    expect(matchesSearch(handover, "wuse")).toBe(false);
  });
});

describe("PDFs", () => {
  it("quote shows naira amounts, deadline and Nigerian letters, but not the rate or buffer", async () => {
    const { text } = await pdfText(buildQuotePdf(quote, profile, fonts));
    expect(text).toContain("Prepared for Ọláṣẹni Bala");
    expect(text).toContain("30 December 2026");
    expect(text).toContain("Ìbàdàn");
    expect(text).toContain("₦1,226,113"); // 700 x 1637 x 1.07
    expect(text).toMatch(/Valid until Thu, 31 Dec, 13:00/);
    expect(text).toContain("70% upfront");
    expect(text).not.toMatch(/1,?637|1,?752|buffer|7%/);
  });

  it("marks an unsent quote as a draft", async () => {
    const draft = { ...quote, valid_until: null };
    expect((await pdfText(buildQuotePdf(draft, profile, fonts))).text).toContain("DRAFT");
  });

  it("certificate shows serials, supplier, terms and signatory", async () => {
    const { id } = await readyHandover();
    await signHandover(id, { signed_by: "Ada Obi", signature_data_url: SIGNATURE });
    const { text } = await pdfText(buildHandoverPdf(await get(id), profile, fonts));
    for (const part of [
      "b-001",
      "Alaba Power",
      "Not recorded",
      "LED TV",
      "pressing irons",
      "Ada Obi",
    ]) {
      expect(text).toContain(part);
    }
  });

  it.each([1, 8, 12, 16, 20, 40])(
    "keeps the terms and signature on one page with %i appliances",
    async (count) => {
      const { id } = await readyHandover();
      await signHandover(id, { signed_by: "Ada Obi", signature_data_url: SIGNATURE });
      const handover = await get(id);
      const approved_loads = Array.from({ length: count }, () => handover.approved_loads[0]);
      const blob = buildHandoverPdf({ ...handover, approved_loads }, profile, fonts);
      const pdf = await getDocumentProxy(new Uint8Array(await blob.arrayBuffer()));
      const { text } = await extractText(pdf, { mergePages: false });
      const page = text.find((t) => t.includes("Overload protection"));
      expect(page).toContain("Ada Obi");
    },
  );

  it("refuses to certify an unsigned handover", async () => {
    const handover = await readyHandover();
    expect(() => buildHandoverPdf(handover, profile, fonts)).toThrow("signed");
  });

  it("continues long quotes on more pages", async () => {
    const long = {
      ...quote,
      items: Array.from({ length: 60 }, (_, i) => ({
        ...quote.items[3],
        id: `${i}`,
        description: `Part ${i}`,
      })),
    };
    const { text, totalPages } = await pdfText(buildQuotePdf(long, profile, fonts));
    expect(totalPages).toBeGreaterThan(1);
    expect(text).toContain("Part 59");
    expect(text).toContain(`Page ${totalPages} of ${totalPages}`);
  });
});

it("makes file names every browser accepts", () => {
  expect(safeFileName("Quote Ọlá/ṣẹni Ɓala 😀")).toBe("Quote Olaseni Bala");
});

it("ends a warranty on the last day of a shorter month", () => {
  expect(addMonths("2026-08-31T10:00:00.000Z", 6)).toBe("2027-02-28T10:00:00.000Z");
  expect(addMonths("2026-12-30T10:00:00.000Z", 12)).toBe("2027-12-30T10:00:00.000Z");
});
