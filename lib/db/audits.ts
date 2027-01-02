import { createRecord, updateRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { sizeSystem } from "@/lib/solarMath";
import type { LoadAudit, SyncFields } from "@/types/models";

type AuditInputs = Omit<LoadAudit, keyof SyncFields | "sizing">;

export function createAudit(
  client: Pick<LoadAudit, "client_name" | "client_phone" | "site_address"> &
    Partial<Pick<LoadAudit, "customer_id">>,
): Promise<LoadAudit> {
  return createRecord(
    db.load_audits,
    withSizing({
      customer_id: null,
      ...client,
      region: "south",
      battery_chemistry: "LiFePO4",
      autonomy_hours: 12,
      items: [],
    }),
  );
}

/** Every edit recalculates the sizing, so the two can never disagree. */
export function updateAudit(
  id: string,
  change: (current: LoadAudit) => Partial<AuditInputs>,
): Promise<void> {
  return updateRecord(db.load_audits, id, (current) =>
    withSizing({ ...current, ...change(current) }),
  );
}

function withSizing<T extends AuditInputs>(audit: T) {
  return {
    ...audit,
    sizing: sizeSystem(audit.items, {
      chemistry: audit.battery_chemistry,
      autonomyHours: audit.autonomy_hours,
      region: audit.region,
    }),
  };
}
