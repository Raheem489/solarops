import type { SupabaseClient } from "@supabase/supabase-js";

import { PAGE_SIZE, RejectedError, type Remote, type RemoteRow } from "@/lib/sync/engine";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const BUCKET = "site-photos";

/** Without these settings the app still works fully, on this device only. */
export const cloudConfigured = Boolean(URL && KEY);

let client: Promise<SupabaseClient> | null = null;

/** Loaded on demand, so installers who have not signed in never run it. */
export function getSupabase(): Promise<SupabaseClient> {
  if (!URL || !KEY) throw new Error("Cloud backup is not configured");
  const url = URL;
  const key = KEY;
  client ??= import("@supabase/supabase-js").then(
    ({ createClient }) => createClient(url, key),
    (error) => {
      client = null; // allow another try
      throw error;
    },
  );
  return client;
}

export function createRemote(supabase: SupabaseClient, userId: string): Remote {
  const bucket = supabase.storage.from(BUCKET);
  return {
    async fetchChanges(table, after) {
      const { data, error, status } = await supabase
        .from(table)
        .select("*")
        .or(
          `server_updated_at.gt."${after.server_updated_at}",` +
            `and(server_updated_at.eq."${after.server_updated_at}",id.gt.${after.id})`,
        )
        .order("server_updated_at")
        .order("id")
        .limit(PAGE_SIZE);
      if (error) throw toError(error.message, status);
      return data as RemoteRow[];
    },
    async upsert(table, rows) {
      const { error, status } = await supabase.from(table).upsert(rows);
      if (error) throw toError(error.message, status);
    },
    async uploadPhoto(id, blob) {
      const { error } = await bucket.upload(photoPath(userId, id), blob, {
        contentType: "image/jpeg",
        upsert: true, // an interrupted sync may send it twice
      });
      if (error) throw error;
    },
    async removePhoto(id) {
      const { error } = await bucket.remove([photoPath(userId, id)]);
      if (error) throw error;
    },
  };
}

export async function downloadPhoto(
  supabase: SupabaseClient,
  userId: string,
  id: string,
): Promise<Blob> {
  const { data, error } = await supabase.storage.from(BUCKET).download(photoPath(userId, id));
  if (error) throw error;
  return data;
}

function photoPath(userId: string, id: string): string {
  return `${userId}/${id}.jpg`;
}

/** 400, 403, 409 and 422 mean this data was refused; anything else is worth retrying. */
function toError(message: string, status: number): Error {
  return [400, 403, 409, 422].includes(status) ? new RejectedError(message) : new Error(message);
}
