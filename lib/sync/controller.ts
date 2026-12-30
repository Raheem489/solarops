import { liveQuery } from "dexie";

import { db } from "@/lib/db/schema";
import { claimDevice, countPending, OtherAccountError, syncAll } from "@/lib/sync/engine";
import { cloudConfigured, createRemote, downloadPhoto, getSupabase } from "@/lib/sync/supabase";

/** `problem` is why the last sync did not finish; null when it did, or none has run yet. */
export type SyncProblem = "signed-out" | "other-account" | "rejected" | "failed" | null;

export interface SyncState {
  running: boolean;
  problem: SyncProblem;
}

const EDIT_SETTLE_MS = 4000;
const REFRESH_MS = 5 * 60 * 1000;

let state: SyncState = { running: false, problem: null };
const listeners = new Set<() => void>();
let current: Promise<void> | null = null;
let runAgain = false;

export function getSyncState(): SyncState {
  return state;
}

export function subscribeSyncState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setState(changes: Partial<SyncState>) {
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener());
}

/**
 * Safe to call at any time. During a sync it queues one more, and every caller waits until all of
 * it has finished.
 */
export function requestSync(): Promise<void> {
  if (!cloudConfigured || !navigator.onLine) return Promise.resolve();
  if (current) runAgain = true;
  else current = runUntilSettled();
  return current;
}

async function runUntilSettled(): Promise<void> {
  setState({ running: true });
  do {
    runAgain = false;
    setState({ problem: await runOnce() });
  } while (runAgain);
  current = null;
  setState({ running: false });
}

async function runOnce(): Promise<SyncProblem> {
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    const user = data.session?.user;
    if (!user) return "signed-out";
    await claimDevice(db, { id: user.id, email: user.email ?? "" });

    const remote = createRemote(supabase, user.id);
    // Only one open tab syncs at a time.
    const result = await navigator.locks.request("solarops-sync", () => syncAll(db, remote));
    await db.meta.put({ key: "last_synced_at", value: new Date().toISOString() });
    return result.rejected > 0 ? "rejected" : null;
  } catch (error) {
    if (error instanceof OtherAccountError) return "other-account";
    console.error("Sync did not finish", error);
    return "failed";
  }
}

/** Syncs on opening, on reconnecting, on returning to the app, and shortly after each edit. */
export function startAutoSync(): () => void {
  if (!cloudConfigured) return () => {};
  let editTimer: ReturnType<typeof setTimeout> | undefined;

  const syncIfOwned = async () => {
    if (document.visibilityState !== "visible") return;
    if (!(await db.meta.get("owner_id"))) return;
    await requestSync();
    // An edit made during the upload stays pending without changing the count watched below.
    if (state.problem === null && (await countPending(db)) > 0) schedule();
  };
  const schedule = () => {
    clearTimeout(editTimer);
    editTimer = setTimeout(trigger, EDIT_SETTLE_MS);
  };
  const trigger = () => void syncIfOwned().catch(() => {}); // blocked storage is reported by the shell

  const edits = liveQuery(() => countPending(db)).subscribe({
    next: (pending) => {
      if (pending > 0) schedule();
    },
    error: () => {},
  });
  const interval = setInterval(trigger, REFRESH_MS);
  window.addEventListener("online", trigger);
  document.addEventListener("visibilitychange", trigger);
  trigger();

  return () => {
    edits.unsubscribe();
    clearTimeout(editTimer);
    clearInterval(interval);
    window.removeEventListener("online", trigger);
    document.removeEventListener("visibilitychange", trigger);
  };
}

/** Fetches an image taken on another device and keeps it for offline use. */
export async function fetchPhoto(id: string): Promise<void> {
  const owner = await db.meta.get("owner_id");
  if (!owner) throw new Error("Not signed in");
  const blob = await downloadPhoto(await getSupabase(), owner.value, id);
  await db.photos.update(id, { blob });
}

/** Needs a connection. Records stay on this device, tied to the same account. */
export async function signOut(): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw error;
  await requestSync(); // finds no session, so the status becomes "signed-out"
}

/** Refuses while anything is not backed up. */
export async function signOutAndClearDevice(): Promise<void> {
  await requestSync();
  if (state.problem || (await countPending(db)) > 0) throw new Error("Not everything is backed up");
  await signOut();
  await db.delete();
  // A full reload, so that the deleted database is created afresh.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/");
}
