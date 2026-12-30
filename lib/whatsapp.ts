import { formatNaira } from "@/lib/currency";
import { priceQuote } from "@/lib/quoteMath";
import { calculatePayback, type Payback } from "@/lib/solarMath";
import type { Quote } from "@/types/models";

export function quotePayback(quote: Quote): Payback {
  return calculatePayback({
    systemCostNgn: priceQuote(quote).totalNgn,
    weeklyFuelSpendNgn: quote.weekly_fuel_spend_ngn,
    gridHoursPerDay: quote.grid_hours_per_day,
    autonomyHours: quote.autonomy_hours,
  });
}

export function formatDeadline(iso: string): string {
  return new Date(iso).toLocaleString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  });
}

/** Client-facing text. The exchange rate and buffer are deliberately left out. */
export function buildQuoteMessage(quote: Quote, companyName: string, validUntil: string): string {
  const { paybackMonths } = quotePayback(quote);
  const sections = [
    `*${companyName}*\nSolar quote for ${quote.client_name}`,
    quote.items.map((item) => `• ${item.quantity} x ${item.description}`).join("\n"),
    `*Total: ${formatNaira(priceQuote(quote).totalNgn)}*` +
      (quote.bos_percentage > 0 ? "\nIncludes cables, breakers, mounting and workmanship." : ""),
    // Rounded up, so the client is never promised a faster payback than calculated.
    paybackMonths !== null &&
      `Pays for itself in about ${Math.ceil(paybackMonths)} months of generator fuel savings.`,
    quote.payment_milestones && `Payment: ${quote.payment_milestones}`,
    `*Valid until ${formatDeadline(validUntil)}.* Prices follow the dollar rate and may change after this.`,
  ];
  return sections.filter(Boolean).join("\n\n");
}

/** Without a phone number, WhatsApp asks the installer to pick the chat. */
export function whatsAppUrl(phone: string, message: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
