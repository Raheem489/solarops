"use client";

import { useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";

import { useOnline } from "@/hooks/use-online";
import { db } from "@/lib/db/schema";
import { getSyncState, subscribeSyncState, type SyncProblem } from "@/lib/sync/controller";
import { countPending } from "@/lib/sync/engine";
import { cloudConfigured } from "@/lib/sync/supabase";

export interface SyncStatus {
  online: boolean;
  running: boolean;
  problem: SyncProblem;
  /** Null until someone has signed in on this device. */
  ownerEmail: string | null;
  lastSyncedAt: string | null;
  pending: number;
  /** "local" means no account, so records are on this device only. */
  state: "offline" | "local" | "problem" | "syncing" | "synced";
}

export function useSyncStatus(): SyncStatus {
  const online = useOnline();
  const { running, problem } = useSyncExternalStore(subscribeSyncState, getSyncState, getSyncState);
  const stored = useLiveQuery(async () => ({
    ownerEmail: (await db.meta.get("owner_email"))?.value ?? null,
    lastSyncedAt: (await db.meta.get("last_synced_at"))?.value ?? null,
    pending: await countPending(db),
  }));
  const { ownerEmail, lastSyncedAt, pending } = stored ?? {
    ownerEmail: null,
    lastSyncedAt: null,
    pending: 0,
  };

  const state = !online
    ? "offline"
    : !cloudConfigured || !ownerEmail
      ? "local"
      : problem
        ? "problem"
        : pending > 0 || !lastSyncedAt
          ? "syncing"
          : "synced";

  return { online, running, problem, ownerEmail, lastSyncedAt, pending, state };
}
