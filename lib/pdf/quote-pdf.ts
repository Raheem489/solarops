import { formatNaira, formatNumber } from "@/lib/currency";
import { formatDate, formatDeadline } from "@/lib/dates";
import { usesDollars } from "@/lib/db/quotes";
import { PdfDocument, type PdfFonts } from "@/lib/pdf/document";
import { lineTotal, priceQuote, unitPriceNgn } from "@/lib/quoteMath";
import { quoteReference } from "@/lib/text";
import { quotePayback } from "@/lib/whatsapp";
import type { BomItem, Profile, Quote } from "@/types/models";

/** Client-facing, so the exchange rate and buffer are deliberately left out. */
export function buildQuotePdf(quote: Quote, profile: Profile, fonts: PdfFonts): Blob {
  const pdf = new PdfDocument(fonts, profile);
  const pricing = priceQuote(quote);
  const payback = quotePayback(quote);
  const ref = quoteReference(quote);
  const solar = quote.job_type === "solar";
  const row = (item: BomItem) => [
    item.description,
    formatNumber(item.quantity, 2),
    formatNaira(unitPriceNgn(item, pricing.effectiveRate)),
    formatNaira(lineTotal(item, pricing.effectiveRate)),
  ];
  const labour = quote.items.filter((item) => item.category === "labour");
  const materials = quote.items.filter((item) => item.category !== "labour");

  pdf.letterhead(profile, solar ? "Solar system quote" : "Quote", [
    `Prepared for ${quote.client_name}`,
    !solar && quote.site_address ? `Site: ${quote.site_address}` : "",
    `Quote ${ref}, ${formatDate(quote.sent_at ?? quote.updated_at)}`,
  ]);
  pdf.notice(
    quote.valid_until
      ? `Valid until ${formatDeadline(quote.valid_until)} (Lagos time). ${
          solar
            ? "Equipment prices follow the US dollar, so this"
            : usesDollars(quote)
              ? "Some prices follow the US dollar, so this"
              : "This"
        } quote must be confirmed again after that time.`
      : "DRAFT. This is not a valid quote and prices may change.",
  );

  if (quote.job_description.trim()) {
    pdf.heading("Work to be done");
    pdf.text(quote.job_description.trim());
  }

  pdf.heading(solar ? "Equipment and installation" : "Materials and labour");
  pdf.table(
    ["Item", "Qty", "Unit price", "Amount"],
    [
      ...materials.map(row),
      ...labour.map(row),
      ...(pricing.bosNgn > 0
        ? [["Cables, breakers, mounting and workmanship", "", "", formatNaira(pricing.bosNgn)]]
        : []),
    ],
    {
      foot: [
        ...(materials.length > 0 && labour.length > 0
          ? [
              ["Materials", "", "", formatNaira(pricing.equipmentNgn)],
              ["Labour", "", "", formatNaira(pricing.labourNgn)],
            ]
          : []),
        ["Total", "", "", formatNaira(pricing.totalNgn)],
      ],
      numeric: [1, 2, 3],
      widths: { 1: 18, 2: 36, 3: 38 },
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

  if (profile.bank_accounts.length > 0) {
    pdf.heading("Pay to");
    for (const account of profile.bank_accounts) {
      pdf.reserve(16);
      pdf.text(`${account.bank_name}, ${account.account_number}`, { bold: true, gap: 0.5 });
      pdf.text(account.account_name);
    }
  }

  if (solar) {
    pdf.heading("Designed to power");
    pdf.text(quote.loads.map((load) => `${load.quantity} x ${load.name}`).join(", "));
    pdf.text(`Battery backup: ${formatNumber(quote.autonomy_hours)} hours from dusk.`);
  }

  // A draft is not an offer yet, so it is never signed.
  if (profile.signature_data_url && quote.sent_at) {
    pdf.reserve(40);
    pdf.signature(profile.signature_data_url, `For ${profile.company_name}`, 45);
  }

  return pdf.finish(`${profile.company_name}, quote ${ref}`);
}
