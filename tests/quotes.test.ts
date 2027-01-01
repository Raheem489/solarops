import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";

import { createAudit, updateAudit } from "@/lib/db/audits";
import {
  createQuoteFromAudit,
  isExpired,
  markQuoteSent,
  quoteProblems,
  reviseQuote,
  updateDraftQuote,
} from "@/lib/db/quotes";
import { createRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { toWhatsAppNumber } from "@/lib/phone";
import { buildBom, priceQuote } from "@/lib/quoteMath";
import { sizeSystem, type BatteryChemistry } from "@/lib/solarMath";
import { buildQuoteMessage, whatsAppUrl } from "@/lib/whatsapp";
import { NEW_DOCUMENT_SETTINGS } from "@/lib/documentStyle";
import type { Profile } from "@/types/models";

const load = {
  appliance_id: "x",
  name: "Load",
  running_watts: 2400,
  surge_watts: 2400,
  quantity: 1,
  day_hours: 3,
  night_hours: 4,
};

let profile: Profile;

beforeEach(async () => {
  await Promise.all([db.profiles.clear(), db.load_audits.clear(), db.quotes.clear()]);
  profile = await createRecord(db.profiles, {
    ...NEW_DOCUMENT_SETTINGS,
    trades: ["solar"],
    company_name: "Bright Solar",
    logo_url: null,
    phone: "2348031234567",
    business_address: "Ibadan",
    license_number: null,
    usd_to_ngn_rate: 1600,
    rate_updated_at: "2026-12-30T00:00:00.000Z",
    fx_buffer_percentage: 5,
    quote_validity_hours: 24,
    default_payment_milestones: "70% upfront",
  });
});

async function newQuote() {
  const { id } = await createAudit({
    client_name: "Ada",
    client_phone: "2348031234567",
    site_address: "",
  });
  await updateAudit(id, () => ({ items: [load] }));
  return createQuoteFromAudit((await db.load_audits.get(id))!, profile);
}

describe("buildBom", () => {
  const bom = (watts: number, chemistry: BatteryChemistry = "LiFePO4") =>
    buildBom(
      sizeSystem([{ ...load, running_watts: watts, surge_watts: watts }], {
        chemistry,
        autonomyHours: 12,
        region: "south",
      }),
      chemistry,
    ).map((i) => `${i.quantity} x ${i.description}`);

  it("lists equipment for a 48V lithium system", () => {
    // 9.6kWh night / 0.85 = 11.3kWh; 16.8kWh day / 3.6 = 4.67kW; 9 x 550W / 48V x 1.25 = 129A
    expect(bom(2400)).toEqual([
      "1 x 5kVA 48V inverter",
      "3 x 5.12kWh 48V LiFePO4 battery",
      "9 x 550W solar panel",
      "2 x 120A 48V MPPT charge controller",
    ]);
  });

  it("wires lead-acid batteries in full strings", () => {
    expect(bom(2400, "LeadAcid")[1]).toBe("8 x 12V 220Ah tubular battery");
    expect(bom(1200, "LeadAcid")[1]).toBe("4 x 12V 220Ah tubular battery"); // 24V pairs
  });

  it("uses parallel inverters above 20kVA, and nothing for an empty audit", () => {
    expect(bom(16000)[0]).toBe("3 x 10kVA 48V inverter");
    expect(bom(0)).toEqual([]);
  });
});

describe("priceQuote", () => {
  it("applies the rate and buffer to USD lines only", () => {
    const pricing = priceQuote({
      items: [
        { category: "inverter", quantity: 2, unit_price: 500, currency: "USD" },
        { category: "other", quantity: 3, unit_price: 100_000, currency: "NGN" },
      ],
      usd_to_ngn_rate: 1600,
      fx_buffer_percentage: 5,
      bos_percentage: 10,
    });
    expect(pricing.effectiveRate).toBeCloseTo(1680);
    expect(pricing.equipmentNgn).toBe(1_980_000);
    expect(pricing.bosNgn).toBe(198_000);
    expect(pricing.totalNgn).toBe(2_178_000);
  });
});

describe("quote lifecycle", () => {
  it("blocks sharing until priced, then remembers prices for the next quote", async () => {
    const quote = await newQuote();
    expect(quoteProblems(quote)).toEqual(["Enter a price for 4 items."]);

    await updateDraftQuote(quote.id, (q) => ({
      items: q.items.map((i) => ({ ...i, unit_price: 100 })),
    }));
    const priced = (await db.quotes.get(quote.id))!;
    expect(quoteProblems(priced)).toEqual([]);
    // 15 units x $100 x 1680, plus 15%
    expect(priced.total_ngn).toBe(2_898_000);

    const next = await newQuote();
    expect(next.items.every((i) => i.unit_price === 100)).toBe(true);
  });

  it("freezes a sent quote, and revising reopens it at the current rate", async () => {
    const { id } = await newQuote();
    await updateDraftQuote(id, (q) => ({
      items: q.items.map((i) => ({ ...i, unit_price: 100 })),
    }));
    await markQuoteSent(id, "2026-12-31T12:00:00.000Z");
    await updateDraftQuote(id, () => ({ bos_percentage: 99 }));
    expect(await db.quotes.get(id)).toMatchObject({ status: "sent", bos_percentage: 15 });

    await reviseQuote(id, { ...profile, usd_to_ngn_rate: 2000, fx_buffer_percentage: 0 });
    expect(await db.quotes.get(id)).toMatchObject({
      status: "draft",
      valid_until: null,
      total_ngn: 3_450_000,
    });
  });

  it("expires only sent quotes", () => {
    const valid_until = "2026-12-31T12:00:00.000Z";
    const at = Date.parse(valid_until);
    expect(isExpired({ status: "sent", valid_until }, at - 1)).toBe(false);
    expect(isExpired({ status: "sent", valid_until }, at)).toBe(true);
    expect(isExpired({ status: "accepted", valid_until }, at)).toBe(false);
  });

  it("does not lose overlapping edits", async () => {
    const { id } = await createAudit({ client_name: "A", client_phone: "", site_address: "" });
    await updateAudit(id, () => ({ items: [load] }));
    const addOne = () =>
      updateAudit(id, (a) => ({ items: [{ ...a.items[0], quantity: a.items[0].quantity + 1 }] }));
    await Promise.all([addOne(), addOne(), addOne()]);
    const audit = (await db.load_audits.get(id))!;
    expect(audit.items[0].quantity).toBe(4);
    expect(audit.sizing.runningWatts).toBe(9600);
  });
});

describe("WhatsApp message", () => {
  it("shows specs, total, payback and Lagos-time deadline, but not the rate or buffer", async () => {
    const quote = {
      ...(await newQuote()),
      items: [
        {
          id: "1",
          category: "inverter" as const,
          description: "5kVA 48V inverter",
          quantity: 1,
          unit_price: 1_000_000,
          currency: "NGN" as const,
        },
      ],
      weekly_fuel_spend_ngn: 60_000,
    };
    const text = buildQuoteMessage(
      quote,
      { company_name: "Bright Solar", bank_accounts: [] },
      "2026-12-31T12:00:00.000Z",
    );
    expect(text).toContain("• 1 x 5kVA 48V inverter");
    expect(text).toContain("*Total: ₦1,150,000*");
    expect(text).toContain("about 5 months"); // 1.15m / 260k = 4.4
    expect(text).toMatch(/31 Dec.*13:00/);
    expect(text).not.toMatch(/1,?600|buffer|5%/);

    const url = new URL(whatsAppUrl(quote.client_phone, text));
    expect(url.pathname).toBe("/2348031234567");
    expect(url.searchParams.get("text")).toBe(text);
  });
});

it.each([
  ["0803 123 4567", "2348031234567"],
  ["803-123-4567", "2348031234567"],
  ["+234 (0)803 123 4567", "2348031234567"],
  ["2348031234567", "2348031234567"],
  ["+44 7911 123456", "447911123456"],
  ["0803 123 456", null],
  ["+234 803 123", null],
  ["", null],
])("phone %s becomes %s", (input, expected) => {
  expect(toWhatsAppNumber(input)).toBe(expected);
});
