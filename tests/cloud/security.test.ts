import "fake-indexeddb/auto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

import { createAudit } from "@/lib/db/audits";
import { openHandover, savePhoto } from "@/lib/db/handovers";
import { rememberCustomer } from "@/lib/db/customers";
import { savePrice } from "@/lib/db/prices";
import { createGeneralQuote, createQuoteFromAudit } from "@/lib/db/quotes";
import { createRecord } from "@/lib/db/records";
import { db, SolarOpsDB } from "@/lib/db/schema";
import { countPending, syncAll, SYNCED_TABLES } from "@/lib/sync/engine";
import { createRemote, downloadPhoto } from "@/lib/sync/supabase";
import { NEW_DOCUMENT_SETTINGS } from "@/lib/documentStyle";
import type { Appliance, Profile } from "@/types/models";

/** Creates throwaway accounts, so run it only against a local or test project. */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("Refusing to test against a live project");

const anonymous = createClient(url, key, { auth: { persistSession: false } });
let ada: SupabaseClient;
let bola: SupabaseClient;
let adaId: string;
let bolaId: string;
let photoId: string;

async function signUp(name: string): Promise<[SupabaseClient, string]> {
  const client = createClient(url, key, {
    auth: { persistSession: false, storageKey: name },
  });
  const { data, error } = await client.auth.signUp({
    email: `${name}-${crypto.randomUUID()}@example.com`,
    password: "correct-horse-battery",
  });
  if (error || !data.user) throw error ?? new Error("No user");
  return [client, data.user.id];
}

beforeAll(async () => {
  [ada, adaId] = await signUp("ada");
  [bola, bolaId] = await signUp("bola");

  const profile = await createRecord<Profile>(db.profiles, {
    ...NEW_DOCUMENT_SETTINGS,
    trades: ["solar"],
    company_name: "Ada Solar",
    logo_url: null,
    phone: "2348031234567",
    business_address: "",
    license_number: null,
    usd_to_ngn_rate: 1650.5,
    rate_updated_at: new Date().toISOString(),
    fx_buffer_percentage: 3,
    quote_validity_hours: 24,
    default_payment_milestones: "",
  });
  await createRecord<Appliance>(db.appliances, {
    name: "Kettle",
    category: "kitchen",
    running_watts: 2000,
    surge_watts: 2000,
    default_day_hours: 0,
    default_night_hours: 0,
    is_custom: true,
  });
  const audit = await createAudit({ client_name: "Client", client_phone: "", site_address: "" });
  const quote = await createQuoteFromAudit(audit, profile);
  const handover = await openHandover(quote);
  await savePhoto(handover.id, "inverter", new Blob(["image"], { type: "image/jpeg" }));
  const client = { client_name: "Client", client_phone: "", site_address: "Ikeja" };
  const general = await createGeneralQuote(
    { ...client, customer_id: await rememberCustomer(client, null) },
    profile,
  );
  await savePrice({ description: "Pipe", labour: false, unit_price: 1200.5, currency: "NGN" });
  const job = await openHandover(general);
  photoId = (await db.photos.toArray())[0].id;
  await savePhoto(job.id, "before", new Blob(["before"], { type: "image/jpeg" }));
  expect(await syncAll(db, createRemote(ada, adaId))).toEqual({ rejected: 0 });
});

describe("cloud", () => {
  it("accepts every record type, and restores them identically on another device", async () => {
    expect(await countPending(db)).toBe(0);
    const tablet = new SolarOpsDB("tablet");
    await syncAll(tablet, createRemote(ada, adaId));
    for (const name of SYNCED_TABLES) {
      const [here, there] = await Promise.all([
        db.table(name).toArray(),
        tablet.table(name).toArray(),
      ]);
      const withoutImage = (rows: object[]) => rows.map((row) => ({ ...row, blob: undefined }));
      expect(there.length, name).toBeGreaterThan(0);
      expect(withoutImage(there)).toEqual(withoutImage(here));
    }
    expect(await (await downloadPhoto(ada, adaId, photoId)).text()).toBe("image");
  });

  it.each(SYNCED_TABLES)("hides %s from other accounts and signed-out visitors", async (table) => {
    expect((await ada.from(table).select("id")).data).not.toHaveLength(0);
    expect((await bola.from(table).select("id")).data).toEqual([]);
    expect((await anonymous.from(table).select("id")).error).not.toBeNull();
  });

  it("stops other accounts from changing, taking over or planting records", async () => {
    const { data } = await ada.from("appliances").select("*").single();
    const { server_updated_at: _, ...row } = data!;
    await bola.from("appliances").update({ name: "hacked" }).eq("id", row.id);
    expect(
      (await bola.from("appliances").upsert({ ...row, user_id: bolaId })).error,
    ).not.toBeNull();
    expect(
      (await bola.from("appliances").insert({ ...row, id: crypto.randomUUID() })).error,
    ).not.toBeNull();
    expect((await ada.from("appliances").delete().eq("id", row.id)).error).not.toBeNull();
    expect((await ada.from("appliances").select("name").single()).data).toEqual({ name: "Kettle" });
  });

  it("keeps photos private", async () => {
    await expect(downloadPhoto(bola, adaId, photoId)).rejects.toThrow();
    await expect(downloadPhoto(anonymous, adaId, photoId)).rejects.toThrow();
    const image = new Blob(["fake"], { type: "image/jpeg" });
    const path = `${adaId}/${photoId}.jpg`;
    const { error } = await bola.storage.from("site-photos").upload(path, image, { upsert: true });
    expect(error).not.toBeNull();
    await bola.storage.from("site-photos").remove([path]);
    expect(await (await downloadPhoto(ada, adaId, photoId)).text()).toBe("image");
  });

  it("ignores a late upload of an older edit, and caps edits dated in the future", async () => {
    const { data } = await ada.from("appliances").select("*").single();
    const { user_id: _u, server_updated_at: _s, ...row } = data!;
    await ada
      .from("appliances")
      .upsert({ ...row, name: "old", updated_at: "2020-01-01T00:00:00Z" });
    expect((await ada.from("appliances").select("name").single()).data).toEqual({ name: "Kettle" });

    await ada
      .from("appliances")
      .upsert({ ...row, name: "new", updated_at: "2099-01-01T00:00:00Z" });
    const { data: after } = await ada.from("appliances").select("name, updated_at").single();
    expect(after!.name).toBe("new");
    expect(Date.parse(after!.updated_at)).toBeLessThan(Date.parse("2090-01-01"));
  });
});
