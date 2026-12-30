import type { EntityTable } from "dexie";

import type { SyncFields } from "@/types/models";

// All writes go through these helpers so that no local change escapes the sync queue.

type Draft<T extends SyncFields> = Omit<T, keyof SyncFields>;

export async function createRecord<T extends SyncFields>(
  table: EntityTable<T, "id">,
  draft: Draft<T>,
): Promise<T> {
  const now = new Date().toISOString();
  const record = {
    ...draft,
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
    deleted_at: null,
    sync_status: "pending",
  } as unknown as T;
  await table.add(record as Parameters<typeof table.add>[0]);
  return record;
}

export async function updateRecord<T extends SyncFields>(
  table: EntityTable<T, "id">,
  id: string,
  changes: Partial<Draft<T>>,
): Promise<void> {
  await patch(table, id, changes);
}

export async function softDeleteRecord<T extends SyncFields>(
  table: EntityTable<T, "id">,
  id: string,
): Promise<void> {
  await patch(table, id, { deleted_at: new Date().toISOString() });
}

async function patch<T extends SyncFields>(
  table: EntityTable<T, "id">,
  id: string,
  changes: object,
): Promise<void> {
  const matched = await table
    .where(":id")
    .equals(id)
    .modify((record) => {
      Object.assign(record, changes, {
        updated_at: new Date().toISOString(),
        sync_status: "pending",
      });
    });
  if (matched === 0) throw new Error(`No ${table.name} record with id ${id}`);
}
