import type { BatteryChemistry, LoadItem, Region, SystemSizing } from "@/lib/solarMath";

// Record fields are snake_case so they match the Supabase columns one-to-one (see supabase/migrations).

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

export type Trade =
  | "solar"
  | "electrical"
  | "plumbing"
  | "cooling"
  | "painting"
  | "tiling"
  | "carpentry"
  | "welding"
  | "building"
  | "other";

/** Solar jobs are sized by a load audit. Every other trade shares one general form. */
export type JobType = "solar" | "general";

export type DocumentLayout = "bold" | "classic" | "simple";

export interface BankAccount {
  id: string;
  bank_name: string;
  account_number: string;
  account_name: string;
}

export interface Profile extends SyncFields {
  /** At least one; they decide which tools are shown. */
  trades: Trade[];
  company_name: string;
  /** A data: URL, so that PDFs can show the logo offline. */
  logo_url: string | null;
  /** International digits only, as wa.me expects, e.g. "2348031234567". */
  phone: string;
  business_address: string;
  license_number: string | null;
  /** 0 when not set, which only solar work requires. */
  usd_to_ngn_rate: number;
  /** When the rate was last confirmed, so stale rates can be flagged. */
  rate_updated_at: string;
  fx_buffer_percentage: number;
  quote_validity_hours: number;
  default_payment_milestones: string;
  document_layout: DocumentLayout;
  /** One of DOCUMENT_COLORS, as "#rrggbb". */
  document_color: string;
  /** Printed on quotes, so clients know where to pay. */
  bank_accounts: BankAccount[];
  /** The artisan's own signature, printed on sent quotes. */
  signature_data_url: string | null;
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

export interface Customer extends SyncFields {
  name: string;
  /** wa.me format, or empty when unknown. */
  phone: string;
  /** Their usual site. A job at a different one does not change it. */
  address: string;
}

/** An item or type of labour the artisan charges for often. */
export interface PriceItem extends SyncFields {
  description: string;
  labour: boolean;
  unit_price: number;
  currency: "USD" | "NGN";
}

export interface LoadAudit extends SyncFields {
  /** Null on records made before customers were saved. */
  customer_id: string | null;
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
  "inverter" | "battery" | "panel" | "charge_controller" | "balance_of_system" | "labour" | "other";

export interface BomItem {
  id: string;
  category: BomCategory;
  description: string;
  /** May be a fraction in general work, e.g. 42.5 square metres. Units of equipment are whole. */
  quantity: number;
  unit_price: number;
  /** Only USD-priced lines are converted and buffered. */
  currency: "USD" | "NGN";
}

/** Expiry is not stored: a sent quote is expired once `valid_until` has passed. */
export type QuoteStatus = "draft" | "sent" | "accepted";

export interface Quote extends SyncFields {
  /** Chosen by the artisan, e.g. "BP-0042". Empty on quotes made before numbers were added. */
  quote_number: string;
  job_type: JobType;
  /** Null on records made before customers were saved. */
  customer_id: string | null;
  /** Null for general work. */
  audit_id: string | null;
  /** What general work involves; empty for solar. */
  job_description: string;
  site_address: string;
  status: QuoteStatus;
  /** Client, loads and autonomy are copied, so later audit edits never alter this quote. */
  client_name: string;
  client_phone: string;
  /** Loads, autonomy, installation percentage and fuel figures are empty or 0 for general work. */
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
  /** Both are set when the quote is sent, and null while it is a draft. */
  sent_at: string | null;
  valid_until: string | null;
  /** Null until accepted, and on quotes accepted before this was recorded. */
  accepted_at: string | null;
}

export interface InstalledEquipment {
  id: string;
  category: BomCategory;
  description: string;
  /** Distributor the units came from, for warranty claims. */
  supplier_name: string;
  /** One entry per unit; empty when not recorded. */
  serial_numbers: string[];
}

/** Locked once `signed_at` is set, so the certificate always matches what the client signed. */
export interface Handover extends SyncFields {
  quote_id: string;
  job_type: JobType;
  job_description: string;
  client_name: string;
  client_phone: string;
  site_address: string;
  equipment: InstalledEquipment[];
  approved_loads: LoadItem[];
  workmanship_warranty_months: number;
  /** The exact wording the client agreed to, saved at signing. */
  signed_terms: string[] | null;
  signature_data_url: string | null;
  signed_by: string | null;
  signed_at: string | null;
}

export type PhotoKind = "db_box" | "inverter" | "roof_array" | "before" | "after";

export interface SitePhoto extends SyncFields {
  handover_id: string;
  kind: PhotoKind;
  /** Never changes once set; null until downloaded on a device that did not take the photo. */
  blob: Blob | null;
}
