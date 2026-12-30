"use client";

import { useEffect, useState } from "react";

/** Current time, refreshed twice a minute. Use only in components that mount after data loads. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
