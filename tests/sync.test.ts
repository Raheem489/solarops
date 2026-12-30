import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";

import { createRecord, softDeleteRecord, updateRecord } from "@/lib/db/records";
import { SolarOpsDB } from "@/lib/db/schema";
import {
  claimDevice,
  countPending,
  OtherAccountError,
  PAGE_SIZE,
  RejectedError,
  syncAll,
  type Remote,
  type RemoteRow,
  type SyncedTable,
} from "@/lib/sync/engine";
import type { Appliance, SitePhoto } from "@/types/models";

/** Follows the same rules as supabase/migrations. */
class FakeCloud implements Remote {
  rows = new Map<SyncedTable, Map<string, RemoteRow>>();
  images = new Map<string, Blob>();
  tick = Date.parse("2026-12-30T00:00:00Z");
  online = true;
  beforeUpsert: () => Promise<void> = async () => {};

  async fetchChanges(table: SyncedTable, after: { server_updated_at: string; id: string }) {
    this.check();
    const key = (r: { server_updated_at: string; id: string }) =>
      `${new Date(r.server_updated_at).toISOString()}|${r.id}`;
    return [...(this.rows.get(table)?.values() ?? [])]
      .filter((r) => key(r) > key(after))
      .sort((a, b) => key(a).localeCompare(key(b)))
      .slice(0, PAGE_SIZE)
      .map((r) => ({ ...r }));
  }

  async upsert(table: SyncedTable, rows: object[]) {
    this.check();
    await this.beforeUpsert();
    const incoming = rows as (RemoteRow & { updated_at: string; name?: string })[];
    if (incoming.some((r) => r.name === "bad")) throw new RejectedError("refused");
    const stored = this.rows.get(table) ?? new Map<string, RemoteRow>();
    this.rows.set(table, stored);
    for (const row of incoming) {
      const old = stored.get(row.id) as { updated_at?: string } | undefined;
      if (old?.updated_at && row.updated_at < old.updated_at) continue;
      this.tick += 10_000;
      stored.set(row.id, {
        ...row,
        user_id: "u1",
        server_updated_at: new Date(this.tick).toISOString().replace("Z", "+00:00"),
      });
    }
  }

  async uploadPhoto(id: string, blob: Blob) {
    this.check();
    this.images.set(id, blob);
  }

  async removePhoto(id: string) {
    this.check();
    this.images.delete(id);
  }

  private check() {
    if (!this.online) throw new Error("Failed to fetch");
  }
}

let cloud: FakeCloud;
let phone: SolarOpsDB;
let tablet: SolarOpsDB;
let count = 0;

beforeEach(() => {
  cloud = new FakeCloud();
  phone = new SolarOpsDB(`phone-${count}`);
  tablet = new SolarOpsDB(`tablet-${count++}`);
});

const add = (db: SolarOpsDB, name = "Kettle") =>
  createRecord<Appliance>(db.appliances, {
    name,
    category: "kitchen",
    running_watts: 2000,
    surge_watts: 2000,
    default_day_hours: 0,
    default_night_hours: 0,
    is_custom: true,
  });
const watts = (db: SolarOpsDB, id: string, running_watts: number, at: string) =>
  db.appliances.update(id, { running_watts, updated_at: at, sync_status: "pending" });

describe("sync", () => {
  it("copies records between devices, but never uploads built-in appliances", async () => {
    const { id } = await add(phone);
    await syncAll(phone, cloud);
    await syncAll(tablet, cloud);
    expect(await tablet.appliances.get(id)).toEqual(await phone.appliances.get(id));
    expect(cloud.rows.get("appliances")?.size).toBe(1);
    expect(await countPending(phone)).toBe(0);
  });

  it.each([
    ["phone", "tablet"],
    ["tablet", "phone"],
  ])("keeps the later edit when %s syncs before %s", async (first) => {
    const { id } = await add(phone);
    await syncAll(phone, cloud);
    await syncAll(tablet, cloud);
    await watts(phone, id, 100, "2099-01-01T00:00:00.000Z");
    await watts(tablet, id, 200, "2099-01-02T00:00:00.000Z");
    const order = first === "phone" ? [phone, tablet, phone] : [tablet, phone, tablet];
    for (const device of order) await syncAll(device, cloud);
    expect((await phone.appliances.get(id))?.running_watts).toBe(200);
    expect((await tablet.appliances.get(id))?.running_watts).toBe(200);
  });

  it("keeps an edit made while the previous version was uploading", async () => {
    const { id } = await add(phone);
    cloud.beforeUpsert = async () => {
      cloud.beforeUpsert = async () => {};
      await new Promise((resolve) => setTimeout(resolve, 5));
      await updateRecord(phone.appliances, id, { running_watts: 999 });
    };
    await syncAll(phone, cloud);
    expect(await countPending(phone)).toBe(1);
    await syncAll(phone, cloud);
    await syncAll(tablet, cloud);
    expect((await tablet.appliances.get(id))?.running_watts).toBe(999);
  });

  it("deletes on every device", async () => {
    const { id } = await add(phone);
    await syncAll(phone, cloud);
    await syncAll(tablet, cloud);
    await softDeleteRecord(phone.appliances, id);
    await syncAll(phone, cloud);
    await syncAll(tablet, cloud);
    expect(await phone.appliances.get(id)).toBeUndefined();
    expect(await tablet.appliances.get(id)).toBeUndefined();
  });

  it("loses nothing when the connection drops, and continues later", async () => {
    await add(phone);
    cloud.online = false;
    await expect(syncAll(phone, cloud)).rejects.toThrow("Failed to fetch");
    expect(await countPending(phone)).toBe(1);
    cloud.online = true;
    await syncAll(phone, cloud);
    expect(await countPending(phone)).toBe(0);
  });

  it("uploads the good records when one is refused", async () => {
    await Promise.all([add(phone, "good 1"), add(phone, "bad"), add(phone, "good 2")]);
    expect(await syncAll(phone, cloud)).toEqual({ rejected: 1 });
    expect(cloud.rows.get("appliances")?.size).toBe(2);
    expect(await countPending(phone)).toBe(1);
  });

  it("downloads more than one page", async () => {
    await Promise.all(Array.from({ length: PAGE_SIZE + 20 }, (_, i) => add(phone, `A${i}`)));
    await syncAll(phone, cloud);
    await syncAll(tablet, cloud);
    expect(await tablet.appliances.filter((a) => a.is_custom).count()).toBe(PAGE_SIZE + 20);
  });

  it("stores photo images separately and removes them with the photo", async () => {
    const { id } = await createRecord<SitePhoto>(phone.photos, {
      handover_id: "h",
      kind: "inverter",
      blob: new Blob(["jpeg"]),
    });
    await syncAll(phone, cloud);
    expect(cloud.rows.get("photos")?.get(id)).not.toHaveProperty("blob");
    await syncAll(tablet, cloud);
    expect((await tablet.photos.get(id))?.blob).toBeNull();
    await syncAll(phone, cloud);
    expect((await phone.photos.get(id))?.blob).not.toBeNull();

    await softDeleteRecord(phone.photos, id);
    await syncAll(phone, cloud);
    expect(cloud.images.size).toBe(0);
  });

  it("refuses to mix two accounts on one device", async () => {
    await claimDevice(phone, { id: "u1", email: "a@example.com" });
    await claimDevice(phone, { id: "u1", email: "a@example.com" });
    await expect(claimDevice(phone, { id: "u2", email: "b@example.com" })).rejects.toThrow(
      OtherAccountError,
    );
  });
});
