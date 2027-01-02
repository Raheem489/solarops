const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

export function formatNaira(amount: number): string {
  return naira.format(amount);
}

export function formatNumber(value: number, maximumFractionDigits = 1): string {
  return value.toLocaleString("en-NG", { maximumFractionDigits });
}

/** For choosing the currency of an item's price. */
export const CURRENCIES: { value: "USD" | "NGN"; label: string }[] = [
  { value: "USD", label: "$ USD" },
  { value: "NGN", label: "₦ NGN" },
];

/** A unit price in its own currency, e.g. "$1,250.50". */
export function formatPrice(price: { unit_price: number; currency: "USD" | "NGN" }): string {
  return (price.currency === "USD" ? "$" : "₦") + formatNumber(price.unit_price, 2);
}
