import Dexie, { type EntityTable } from "dexie";

import seedAppliances from "@/data/appliances.json";
import type {
  Appliance,
  Customer,
  Handover,
  LoadAudit,
  PriceItem,
  Profile,
  Quote,
  SitePhoto,
} from "@/types/models";

const SEED_TIMESTAMP = "2026-01-01T00:00:00.000Z";

/** Sync bookkeeping for this device; never uploaded. */
export interface MetaRecord {
  key: string;
  value: string;
}

export class SolarOpsDB extends Dexie {
  profiles!: EntityTable<Profile, "id">;
  appliances!: EntityTable<Appliance, "id">;
  customers!: EntityTable<Customer, "id">;
  price_items!: EntityTable<PriceItem, "id">;
  load_audits!: EntityTable<LoadAudit, "id">;
  quotes!: EntityTable<Quote, "id">;
  handovers!: EntityTable<Handover, "id">;
  photos!: EntityTable<SitePhoto, "id">;
  meta!: EntityTable<MetaRecord, "key">;

  /** The app's first name. Changing it would hide every record already on a phone. */
  constructor(name = "solarops-ng") {
    super(name);

    // Only indexed fields are listed. Changing an index needs a new version() block;
    // never edit one that has shipped.
    this.version(1).stores({
      profiles: "id, sync_status",
      appliances: "id, category, sync_status",
      load_audits: "id, updated_at, sync_status",
      quotes: "id, audit_id, status, updated_at, sync_status",
      handovers: "id, quote_id, updated_at, sync_status",
      photos: "id, handover_id, sync_status",
    });
    this.version(2).stores({ meta: "key" });
    // Everything saved before other trades were added is solar. The cloud fills in the same values,
    // so these records do not need to upload again.
    this.version(3).upgrade(async (tx) => {
      await tx
        .table("profiles")
        .toCollection()
        .modify((p) => {
          p.trades ??= ["solar"];
        });
      await tx
        .table("quotes")
        .toCollection()
        .modify((q) => {
          q.job_type ??= "solar";
          q.job_description ??= "";
          q.site_address ??= "";
        });
      await tx
        .table("handovers")
        .toCollection()
        .modify((h) => {
          h.job_type ??= "solar";
          h.job_description ??= "";
        });
    });
    // Same values as the cloud's defaults, as above.
    this.version(4).upgrade(async (tx) => {
      await tx
        .table("profiles")
        .toCollection()
        .modify((p) => {
          p.document_layout ??= "classic";
          p.document_color ??= "#92400e";
          p.bank_accounts ??= [];
          p.signature_data_url ??= null;
        });
      await tx
        .table("quotes")
        .toCollection()
        .modify((q) => {
          q.quote_number ??= "";
          q.accepted_at ??= null;
        });
    });
    this.version(5)
      .stores({
        customers: "id, updated_at, sync_status",
        price_items: "id, updated_at, sync_status",
      })
      .upgrade(async (tx) => {
        for (const name of ["load_audits", "quotes"]) {
          await tx
            .table(name)
            .toCollection()
            .modify((record) => {
              record.customer_id ??= null;
            });
        }
      });

    // Runs on every open, not just the first, so app updates can correct built-in wattages.
    this.on("ready", (readyDb) => (readyDb as SolarOpsDB).appliances.bulkPut(builtInAppliances()));
  }
}

function builtInAppliances(): Appliance[] {
  return seedAppliances.map((a) => ({
    ...a,
    category: a.category as Appliance["category"],
    is_custom: false,
    created_at: SEED_TIMESTAMP,
    updated_at: SEED_TIMESTAMP,
    deleted_at: null,
    sync_status: "synced", // ships with the app, so there is nothing to upload
  }));
}

export const db = new SolarOpsDB();
