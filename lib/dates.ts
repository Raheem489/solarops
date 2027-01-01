const LAGOS = { timeZone: "Africa/Lagos" } as const;

export function formatDeadline(iso: string): string {
  return new Date(iso).toLocaleString("en-NG", {
    ...LAGOS,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", {
    ...LAGOS,
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Same day of a later month, or that month's last day when it is shorter. */
export function addMonths(iso: string, months: number): string {
  const date = new Date(iso);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + months);
  if (date.getUTCDate() !== day) date.setUTCDate(0);
  return date.toISOString();
}

/** e.g. 36 to "36 hours" and 168 to "7 days". */
export function formatHours(hours: number): string {
  const days = hours / 24;
  if (Number.isInteger(days) && days > 1) return `${days} days`;
  return `${hours} hour${hours === 1 ? "" : "s"}`;
}
