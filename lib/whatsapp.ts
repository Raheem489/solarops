import { formatNaira, formatNumber } from "@/lib/currency";
import { formatDeadline } from "@/lib/dates";
import { usesDollars } from "@/lib/db/quotes";
import { priceQuote } from "@/lib/quoteMath";
import { calculatePayback, type Payback } from "@/lib/solarMath";
import { quoteReference } from "@/lib/text";
import type { BomItem, Profile, Quote } from "@/types/models";

export function quotePayback(quote: Quote): Payback {
  return calculatePayback({
    systemCostNgn: priceQuote(quote).totalNgn,
    weeklyFuelSpendNgn: quote.weekly_fuel_spend_ngn,
    gridHoursPerDay: quote.grid_hours_per_day,
    autonomyHours: quote.autonomy_hours,
  });
}

/** Client-facing text. The exchange rate and buffer are deliberately left out. */
export function buildQuoteMessage(
  quote: Quote,
  profile: Pick<Profile, "company_name" | "bank_accounts">,
  validUntil: string,
): string {
  const { paybackMonths } = quotePayback(quote);
  const pricing = priceQuote(quote);
  const solar = quote.job_type === "solar";
  const list = (items: BomItem[]) =>
    items.map((item) => `• ${formatNumber(item.quantity, 2)} x ${item.description}`).join("\n");
  const labour = quote.items.filter((item) => item.category === "labour");
  const materials = quote.items.filter((item) => item.category !== "labour");
  const sections = [
    `*${profile.company_name}*\n${solar ? "Solar quote" : "Quote"} ${quoteReference(quote)} for ${quote.client_name}`,
    quote.job_description.trim(),
    solar && list(quote.items),
    !solar &&
      materials.length > 0 &&
      `*Materials: ${formatNaira(pricing.equipmentNgn)}*\n${list(materials)}`,
    !solar && labour.length > 0 && `*Labour: ${formatNaira(pricing.labourNgn)}*\n${list(labour)}`,
    `*Total: ${formatNaira(pricing.totalNgn)}*` +
      (quote.bos_percentage > 0 ? "\nIncludes cables, breakers, mounting and workmanship." : ""),
    // Rounded up, so the client is never promised a faster payback than calculated.
    paybackMonths !== null &&
      `Pays for itself in about ${Math.ceil(paybackMonths)} months of generator fuel savings.`,
    quote.payment_milestones && `Payment: ${quote.payment_milestones}`,
    profile.bank_accounts.length > 0 &&
      `Pay to:\n${profile.bank_accounts
        .map((a) => `${a.bank_name}, ${a.account_number}, ${a.account_name}`)
        .join("\n")}`,
    `*Valid until ${formatDeadline(validUntil)}.* ${
      usesDollars(quote) ? "Prices follow the dollar rate and" : "Prices"
    } may change after this.`,
  ];
  return sections.filter(Boolean).join("\n\n");
}

/** Without a phone number, WhatsApp asks the installer to pick the chat. */
export function whatsAppUrl(phone: string, message: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
