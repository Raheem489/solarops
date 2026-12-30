const DAY_MS = 24 * 60 * 60 * 1000;

/** A rate older than a day is flagged, because the naira can move that fast. */
export function rateAge(updatedAt: string, now: number): { label: string; stale: boolean } {
  const days = Math.floor((now - Date.parse(updatedAt)) / DAY_MS);
  if (days < 1) return { label: "in the last 24 hours", stale: false };
  return { label: `${days} day${days > 1 ? "s" : ""} ago`, stale: true };
}
