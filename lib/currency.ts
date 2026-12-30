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
