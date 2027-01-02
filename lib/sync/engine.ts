import type { EntityTable } from "dexie";

import type { SolarOpsDB } from "@/lib/db/schema";
import type { SitePhoto, SyncFields } from "@/types/models";

export const SYNCED_TABLES = [
  "profiles",
  "appliances",
  "customers",
  "price_items",
  "load_audits",
  "quotes",
  "handovers",
  "photos",
] as const;
export type SyncedTable = (typeof SYNCED_TABLES)[number];

export type RemoteRow = Record<string, unknown> & { id: string; server_updated_at: string };

/** Position in the server's change list. */
export interface Cursor {
  server_updated_at: string;
  id: string;
}

export interface Remote {
  /** Up to `PAGE_SIZE` rows changed after the cursor, oldest first. */
  fetchChanges(table: SyncedTable, after: Cursor): Promise<RemoteRow[]>;
  /** Throws `RejectedError` when the server refuses the content of a row. */
  upsert(table: SyncedTable, rows: object[]): Promise<void>;
  uploadPhoto(id: string, blob: Blob): Promise<void>;
  removePhoto(id: string): Promise<void>;
}

/** The server refused a record; sending the same data again will not help. */
export class RejectedError extends Error {}

/** The records on this device belong to a different account. */
export class OtherAccountError extends Error {}

export const PAGE_SIZE = 100;
const PUSH_BATCH = 50;
const FIRST_ID = "00000000-0000-0000-0000-000000000000";
/** Re-reads the last few seconds, in case a row was saved just as the previous sync read past it. */
const OVERLAP_MS = 5000;

export interface SyncResult {
  /** Records the server refused. They stay pending. */
  rejected: number;
}

/**
 * Downloads changes, then uploads local ones. When a record was edited on two devices, the later
 * edit wins. Safe to interrupt at any point: the next run continues.
 */
export async function syncAll(db: SolarOpsDB, remote: Remote): Promise<SyncResult> {
  for (const table of SYNCED_TABLES) await pull(db, remote, table);
  let rejected = 0;
  for (const table of SYNCED_TABLES) rejected += await push(db, remote, table);
  return { rejected };
}

/** Ties this device's records to the first account that signs in, so accounts never mix. */
export async function claimDevice(
  db: SolarOpsDB,
  user: { id: string; email: string },
): Promise<void> {
  await db.transaction("rw", db.meta, async () => {
    const owner = await db.meta.get("owner_id");
    if (owner && owner.value !== user.id) throw new OtherAccountError();
    await db.meta.bulkPut([
      { key: "owner_id", value: user.id },
      { key: "owner_email", value: user.email },
    ]);
  });
}

export async function countPending(db: SolarOpsDB): Promise<number> {
  const counts = await Promise.all(
    SYNCED_TABLES.map((name) =>
      localTable(db, name).where("sync_status").equals("pending").count(),
    ),
  );
  return counts.reduce((sum, count) => sum + count, 0);
}

async function pull(db: SolarOpsDB, remote: Remote, name: SyncedTable): Promise<void> {
  const key = `cursor:${name}`;
  const saved = (await db.meta.get(key))?.value;
  let cursor: Cursor = {
    server_updated_at: new Date(saved ? Date.parse(saved) - OVERLAP_MS : 0).toISOString(),
    id: FIRST_ID,
  };
  const table = localTable(db, name);

  for (;;) {
    const rows = await remote.fetchChanges(name, cursor);
    const last = rows.at(-1);
    if (!last) return;
    await db.transaction("rw", table, db.meta, async () => {
      for (const row of rows) await applyRemote(table, fromRemote(row));
      await db.meta.put({ key, value: last.server_updated_at });
    });
    if (rows.length < PAGE_SIZE) return;
    cursor = { server_updated_at: last.server_updated_at, id: last.id };
  }
}

async function applyRemote(
  table: EntityTable<SyncFields, "id">,
  incoming: SyncFields,
): Promise<void> {
  const local = await table.get(incoming.id);
  if (local?.sync_status === "pending" && local.updated_at >= incoming.updated_at) return;
  if (incoming.deleted_at) {
    if (local) await table.delete(incoming.id);
    return;
  }
  if (local?.updated_at === incoming.updated_at) return;
  // A photo's image is stored separately, so keep the copy this device already has.
  const image =
    table.name === "photos" ? { blob: (local as SitePhoto | undefined)?.blob ?? null } : {};
  await table.put({ ...incoming, ...image });
}

async function push(db: SolarOpsDB, remote: Remote, name: SyncedTable): Promise<number> {
  const table = localTable(db, name);
  const pending = await table.where("sync_status").equals("pending").toArray();
  let rejected = 0;

  for (let start = 0; start < pending.length; start += PUSH_BATCH) {
    const batch = pending.slice(start, start + PUSH_BATCH);
    try {
      await pushRows(db, remote, name, batch);
    } catch (error) {
      if (!(error instanceof RejectedError)) throw error;
      // One bad record must not hold back the others.
      for (const record of batch) {
        try {
          await pushRows(db, remote, name, [record]);
        } catch (rowError) {
          if (!(rowError instanceof RejectedError)) throw rowError;
          console.error(`The server refused ${name} ${record.id}: ${rowError.message}`);
          rejected += 1;
        }
      }
    }
  }
  return rejected;
}

async function pushRows(
  db: SolarOpsDB,
  remote: Remote,
  name: SyncedTable,
  records: SyncFields[],
): Promise<void> {
  if (name === "photos") {
    // The image goes first, so other devices never see a photo that cannot be downloaded.
    for (const photo of records as SitePhoto[]) {
      if (photo.deleted_at) await remote.removePhoto(photo.id);
      else if (photo.blob) await remote.uploadPhoto(photo.id, photo.blob);
    }
  }
  await remote.upsert(name, records.map(toRemote));

  const table = localTable(db, name);
  await db.transaction("rw", table, async () => {
    for (const sent of records) {
      const current = await table.get(sent.id);
      if (current?.updated_at !== sent.updated_at) continue; // edited again while uploading
      if (sent.deleted_at) await table.delete(sent.id);
      else await table.update(sent.id, { sync_status: "synced" });
    }
  });
}

function toRemote(record: SyncFields): object {
  const row: Record<string, unknown> = { ...record };
  delete row.sync_status;
  delete row.blob;
  return row;
}

function fromRemote(row: RemoteRow): SyncFields {
  const record: Record<string, unknown> = { ...row, sync_status: "synced" };
  delete record.user_id;
  delete record.server_updated_at;
  for (const [key, value] of Object.entries(record)) {
    // Postgres writes "+00:00" and microseconds; local records compare ISO strings.
    if (typeof value === "string" && (key.endsWith("_at") || key === "valid_until")) {
      record[key] = new Date(value).toISOString();
    }
  }
  return record as unknown as SyncFields;
}

function localTable(db: SolarOpsDB, name: SyncedTable): EntityTable<SyncFields, "id"> {
  return db.table(name) as unknown as EntityTable<SyncFields, "id">;
}
