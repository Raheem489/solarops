import type { BatteryChemistry, LoadItem, Region, SystemSizing } from "@/lib/solarMath";

// Record fields are snake_case so they match the Supabase columns one-to-one in Phase 4.

export type SyncStatus = "pending" | "synced";

/** Present on every stored record. Timestamps are ISO 8601 UTC. */
export interface SyncFields {
  id: string;
  created_at: string;
  updated_at: string;
  /** Soft delete, so a deletion made offline can still reach the cloud. */
  deleted_at: string | null;
  sync_status: SyncStatus;
}

export interface Profile extends SyncFields {
  company_name: string;
  logo_url: string | null;
  /** International digits only, as wa.me expects, e.g. "2348031234567". */
  phone: string;
  business_address: string;
  license_number: string | null;
  usd_to_ngn_rate: number;
  /** When the rate was last confirmed, so stale rates can be flagged. */
  rate_updated_at: string;
  fx_buffer_percentage: number;
  quote_validity_hours: number;
  default_payment_milestones: string;
}

export type ApplianceCategory = "cooling" | "kitchen" | "utilities";

export interface Appliance extends SyncFields {
  name: string;
  category: ApplianceCategory;
  running_watts: number;
  surge_watts: number;
  /** Equivalent full-load hours: compressor loads cycle, so this is below plugged-in time. */
  default_day_hours: number;
  default_night_hours: number;
  /** Built-in rows are rewritten from the seed file on every launch; custom rows never are. */
  is_custom: boolean;
}

export interface LoadAudit extends SyncFields {
  client_name: string;
  /** wa.me format, or empty when unknown. */
  client_phone: string;
  site_address: string;
  region: Region;
  battery_chemistry: BatteryChemistry;
  autonomy_hours: number;
  /** Copied from the library, so later library edits never alter a signed-off load list. */
  items: LoadItem[];
  sizing: SystemSizing;
}

export type BomCategory =
  | "inverter"
  | "battery"
  | "panel"
  | "charge_controller"
  | "balance_of_system"
  | "other";

export interface BomItem {
  id: string;
  category: BomCategory;
  description: string;
  quantity: number;
  unit_price: number;
  /** Only USD-priced lines are converted and buffered. */
  currency: "USD" | "NGN";
}

/** Expiry is not stored: a sent quote is expired once `valid_until` has passed. */
export type QuoteStatus = "draft" | "sent" | "accepted";

export interface Quote extends SyncFields {
  audit_id: string;
  status: QuoteStatus;
  /** Client, loads and autonomy are copied, so later audit edits never alter this quote. */
  client_name: string;
  client_phone: string;
  loads: LoadItem[];
  autonomy_hours: number;
  items: BomItem[];
  /** Rate and buffer at the time of quoting, not the profile's current values. */
  usd_to_ngn_rate: number;
  fx_buffer_percentage: number;
  bos_percentage: number;
  total_ngn: number;
  weekly_fuel_spend_ngn: number;
  grid_hours_per_day: number;
  payment_milestones: string;
  /** Set when the quote is sent; null while it is a draft. */
  valid_until: string | null;
}

export interface InstalledUnit {
  category: "inverter" | "battery" | "panel";
  serial_number: string;
  supplier_name: string;
}

export interface Handover extends SyncFields {
  quote_id: string;
  units: InstalledUnit[];
  approved_loads: LoadItem[];
  signature_data_url: string | null;
  signed_by: string | null;
  signed_at: string | null;
}

export interface SitePhoto extends SyncFields {
  handover_id: string;
  kind: "db_box" | "inverter" | "roof_array";
  blob: Blob;
}
