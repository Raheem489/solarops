import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { formatNaira } from "@/lib/currency";
import { createRecord, softDeleteRecord, updateRecord } from "@/lib/db/records";
import { SolarOpsDB } from "@/lib/db/schema";
import { sizeSystem } from "@/lib/solarMath";

let db: SolarOpsDB;
let count = 0;

beforeEach(() => {
  db = new SolarOpsDB(`test-${count++}`);
});
afterEach(() => db.delete());

const customAppliance = {
  name: "Water dispenser",
  category: "kitchen" as const,
  running_watts: 500,
  surge_watts: 700,
  default_day_hours: 3,
  default_night_hours: 1,
  is_custom: true,
};

describe("appliance seed", () => {
  it("loads the 12 built-ins, and all are valid engine input", async () => {
    const rows = await db.appliances.toArray();
    expect(rows).toHaveLength(12);
    const items = rows.map((a) => ({
      appliance_id: a.id,
      name: a.name,
      running_watts: a.running_watts,
      surge_watts: a.surge_watts,
      quantity: 1,
      day_hours: a.default_day_hours,
      night_hours: a.default_night_hours,
    }));
    const sizing = sizeSystem(items, { chemistry: "LiFePO4", autonomyHours: 12, region: "south" });
    expect(sizing.runningWatts).toBe(6250);
  });

  it("on reopen, repairs built-ins without duplicating them or touching custom rows", async () => {
    const custom = await createRecord(db.appliances, customAppliance);
    await db.appliances.update("microwave", { running_watts: 1 });
    db.close();

    const reopened = new SolarOpsDB(db.name);
    expect(await reopened.appliances.count()).toBe(13);
    expect((await reopened.appliances.get("microwave"))?.running_watts).toBe(1200);
    expect(await reopened.appliances.get(custom.id)).toEqual(custom);
    reopened.close();
  });
});

describe("record helpers", () => {
  it("queues new, edited and deleted records for sync", async () => {
    const { id, sync_status } = await createRecord(db.appliances, customAppliance);
    expect(sync_status).toBe("pending");

    await db.appliances.update(id, { sync_status: "synced" });
    await updateRecord(db.appliances, id, { running_watts: 550 });
    expect(await db.appliances.get(id)).toMatchObject({
      running_watts: 550,
      sync_status: "pending",
    });

    await db.appliances.update(id, { sync_status: "synced" });
    await softDeleteRecord(db.appliances, id);
    const pending = await db.appliances.where("sync_status").equals("pending").toArray();
    expect(pending).toHaveLength(1);
    expect(pending[0].deleted_at).not.toBeNull();
  });

  it("fails loudly when the record does not exist", async () => {
    await expect(updateRecord(db.appliances, "nope", {})).rejects.toThrow("No appliances record");
  });
});

it("formats naira", () => {
  expect(formatNaira(1234567.4)).toBe("₦1,234,567");
});
