"use client";

import { useLiveQuery } from "dexie-react-hooks";

import { db } from "@/lib/db/schema";
import type { ApplianceCategory } from "@/types/models";

const CATEGORIES: { id: ApplianceCategory; label: string }[] = [
  { id: "cooling", label: "Cooling" },
  { id: "kitchen", label: "Kitchen & preservation" },
  { id: "utilities", label: "Utilities & office" },
];

export function ApplianceLibrary() {
  // Errors are returned, not thrown, so blocked storage shows a message instead of a blank page.
  const result = useLiveQuery(() =>
    db.appliances.toArray().then(
      (rows) => ({ rows: rows.filter((a) => !a.deleted_at), failed: false }),
      () => ({ rows: [], failed: true }),
    ),
  );

  if (!result) return <p className="mt-8">Loading…</p>;
  if (result.failed) {
    return (
      <p role="alert" className="mt-8 font-semibold text-destructive">
        This browser is blocking offline storage. Leave private browsing or free up space, then
        reload.
      </p>
    );
  }

  return CATEGORIES.map(({ id, label }) => (
    <section key={id} className="mt-8">
      <h2 className="text-xl font-semibold">{label}</h2>
      <ul className="mt-2 divide-y rounded-lg border">
        {result.rows
          .filter((a) => a.category === id)
          .map((a) => (
            <li key={a.id} className="flex min-h-11 items-center justify-between gap-4 px-4 py-2">
              <span>{a.name}</span>
              <span className="shrink-0 text-right tabular-nums">
                <span className="font-semibold">{a.running_watts} W</span>
                {a.surge_watts > a.running_watts && (
                  <span className="block text-muted-foreground">{a.surge_watts} W surge</span>
                )}
              </span>
            </li>
          ))}
      </ul>
    </section>
  ));
}
