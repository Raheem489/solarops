import { formatNaira, formatNumber } from "@/lib/currency";
import { formatDate } from "@/lib/dates";
import { lineTotal, priceQuote } from "@/lib/quoteMath";
import { initials, quoteReference } from "@/lib/text";
import { cn } from "@/lib/utils";
import type { Profile, Quote } from "@/types/models";

/** A quick on-screen likeness of the PDF, in the same layout and colour. */
export function DocumentPreview({ quote, profile }: { quote: Quote; profile: Profile }) {
  const { document_layout: layout, document_color: color } = profile;
  const pricing = priceQuote(quote);
  const bold = layout === "bold";
  const headingColor = layout === "simple" ? undefined : color;
  const rows = [
    ...quote.items.filter((i) => i.category !== "labour"),
    ...quote.items.filter((i) => i.category === "labour"),
  ].map((item) => ({
    id: item.id,
    name: item.description || "Unnamed item",
    quantity: formatNumber(item.quantity, 2),
    amount: lineTotal(item, pricing.effectiveRate),
  }));
  if (pricing.bosNgn > 0) {
    rows.push({
      id: "bos",
      name: "Cables, breakers, mounting and workmanship",
      quantity: "",
      amount: pricing.bosNgn,
    });
  }

  return (
    <div className="overflow-hidden rounded-md border bg-white text-sm shadow-sm">
      <div
        className={cn(
          "flex items-center gap-3 p-4",
          !bold && "mx-4 border-b px-0",
          layout === "classic" && "border-b-2",
        )}
        style={bold ? { background: color, color: "#ffffff" } : { borderColor: headingColor }}
      >
        <span
          className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white font-extrabold"
          style={{ color }}
        >
          {profile.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local data: URL
            <img src={profile.logo_url} alt="" className="size-full object-contain p-0.5" />
          ) : (
            initials(profile.company_name)
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold">{profile.company_name}</p>
          <p className="truncate">+{profile.phone}</p>
        </div>
      </div>
      <div className="space-y-4 p-4">
        <div className="flex justify-between gap-4">
          <p className="min-w-0">
            <strong className="block text-lg">Quote</strong>
            <span className="wrap-anywhere">For {quote.client_name || "your client"}</span>
          </p>
          <p className="text-right">
            <strong className="block wrap-anywhere">{quoteReference(quote)}</strong>
            {formatDate(quote.sent_at ?? quote.updated_at)}
          </p>
        </div>
        {quote.job_description.trim() && (
          <p className="whitespace-pre-line wrap-anywhere">{quote.job_description.trim()}</p>
        )}
        <table className="w-full">
          <thead>
            <tr className="border-b" style={{ color: headingColor }}>
              <th className="py-1 text-left">Item</th>
              <th className="px-2 py-1 text-right">Qty</th>
              <th className="py-1 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 wrap-anywhere">{row.name}</td>
                <td className="px-2 py-2 text-right">{row.quantity}</td>
                <td className="py-2 text-right">{formatNaira(row.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p
          className={cn(
            "flex justify-between gap-4 text-base font-bold tabular-nums",
            bold && "rounded-sm px-3 py-2",
          )}
          style={bold ? { background: color, color: "#ffffff" } : { color: headingColor }}
        >
          <span>Total</span>
          <span>{formatNaira(pricing.totalNgn)}</span>
        </p>
        {quote.payment_milestones && (
          <p className="whitespace-pre-line wrap-anywhere">{quote.payment_milestones}</p>
        )}
        {(profile.bank_accounts.length > 0 || profile.signature_data_url) && (
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              {profile.bank_accounts.length > 0 && <p style={{ color: headingColor }}>Pay to</p>}
              {profile.bank_accounts.map((account) => (
                <p key={account.id} className="wrap-anywhere">
                  <strong>
                    {account.bank_name}, {account.account_number}
                  </strong>
                  <br />
                  {account.account_name}
                </p>
              ))}
            </div>
            {profile.signature_data_url && (
              // eslint-disable-next-line @next/next/no-img-element -- a local data: URL
              <img
                src={profile.signature_data_url}
                alt="Your signature"
                className="w-24 shrink-0"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
