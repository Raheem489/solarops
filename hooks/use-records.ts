"use client";

import type { EntityTable } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";

import { getProfile } from "@/lib/db/quotes";
import type { SyncFields } from "@/types/models";

/** `undefined` while loading, `null` when the record is missing or deleted. */
export function useRecord<T extends SyncFields>(
  table: EntityTable<T, "id">,
  id: string,
): T | null | undefined {
  return useLiveQuery(async () => {
    const record = (await table.where(":id").equals(id).first()) as T | undefined;
    return record && !record.deleted_at ? record : null;
  }, [table, id]);
}

/** Newest first; `undefined` while loading. Tables must index `updated_at`. */
export function useRecentRecords<T extends SyncFields>(
  table: EntityTable<T, "id">,
  limit = Infinity,
): T[] | undefined {
  return useLiveQuery(
    () =>
      table
        .orderBy("updated_at")
        .reverse()
        .filter((r) => !(r as unknown as T).deleted_at)
        .limit(limit)
        .toArray() as unknown as Promise<T[]>,
    [table, limit],
  );
}

export function useProfile() {
  return useLiveQuery(getProfile);
}
