import { formatNaira, formatNumber } from "@/lib/currency";
import { formatDate, formatDeadline } from "@/lib/dates";
import { PdfDocument, reference, type PdfFonts } from "@/lib/pdf/document";
import { lineTotal, priceQuote, unitPriceNgn } from "@/lib/quoteMath";
import { quotePayback } from "@/lib/whatsapp";
import type { Profile, Quote } from "@/types/models";

/** Client-facing, so the exchange rate and buffer are deliberately left out. */
export function buildQuotePdf(quote: Quote, profile: Profile, fonts: PdfFonts): Blob {
  const pdf = new PdfDocument(fonts);
  const pricing = priceQuote(quote);
  const payback = quotePayback(quote);
  const ref = reference("Q", quote.id);

  pdf.letterhead(profile, "Solar system quote", [
    `Prepared for ${quote.client_name}`,
    `Quote ${ref}, ${formatDate(quote.sent_at ?? quote.updated_at)}`,
  ]);
  pdf.notice(
    quote.valid_until
      ? `Valid until ${formatDeadline(quote.valid_until)} (Lagos time). Equipment prices follow the US dollar, so this quote must be confirmed again after that time.`
      : "DRAFT. This is not a valid quote and prices may change.",
  );

  pdf.heading("Equipment and installation");
  pdf.table(
    ["Item", "Qty", "Unit price", "Amount"],
    [
      ...quote.items.map((item) => [
        item.description,
        formatNumber(item.quantity),
        formatNaira(unitPriceNgn(item, pricing.effectiveRate)),
        formatNaira(lineTotal(item, pricing.effectiveRate)),
      ]),
      ...(pricing.bosNgn > 0
        ? [["Cables, breakers, mounting and workmanship", "", "", formatNaira(pricing.bosNgn)]]
        : []),
    ],
    {
      foot: [["Total", "", "", formatNaira(pricing.totalNgn)]],
      numeric: [1, 2, 3],
      widths: { 1: 14, 2: 36, 3: 38 },
    },
  );

  if (payback.paybackMonths !== null) {
    pdf.heading("Generator fuel savings");
    // Rounded up, so the client is never promised a faster payback than calculated.
    pdf.text(
      `Based on ${formatNaira(quote.weekly_fuel_spend_ngn)} of fuel per week, this system saves about ${formatNaira(
        payback.monthlySavingsNgn,
      )} a month, or ${formatNaira(payback.annualSavingsNgn)} a year. It pays for itself in about ${Math.ceil(
        payback.paybackMonths,
      )} months.`,
    );
  }

  if (quote.payment_milestones) {
    pdf.heading("Payment terms");
    pdf.text(quote.payment_milestones);
  }

  pdf.heading("Designed to power");
  pdf.text(quote.loads.map((load) => `${load.quantity} x ${load.name}`).join(", "));
  pdf.text(`Battery backup: ${formatNumber(quote.autonomy_hours)} hours from dusk.`);

  return pdf.finish(`${profile.company_name}, quote ${ref}`);
}
