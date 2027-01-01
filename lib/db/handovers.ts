import { createRecord, softDeleteRecord, updateRecord } from "@/lib/db/records";
import { db } from "@/lib/db/schema";
import { handoverTerms } from "@/lib/handoverTerms";
import type {
  BomCategory,
  Handover,
  InstalledEquipment,
  JobType,
  PhotoKind,
  Quote,
  SitePhoto,
  SyncFields,
} from "@/types/models";

const DEFAULT_WARRANTY_MONTHS = { solar: 12, general: 3 };

/** The photos each kind of job should have. */
export const PHOTO_KINDS: Record<JobType, { kind: PhotoKind; label: string }[]> = {
  solar: [
    { kind: "db_box", label: "DB box" },
    { kind: "inverter", label: "Inverter setup" },
    { kind: "roof_array", label: "Roof array" },
  ],
  general: [
    { kind: "before", label: "Before" },
    { kind: "after", label: "After" },
  ],
};

/** Items that carry serial numbers; cables and similar lines do not. */
const SERIALISED: BomCategory[] = ["inverter", "battery", "panel", "charge_controller"];

type HandoverInputs = Pick<
  Handover,
  "client_name" | "site_address" | "job_description" | "equipment" | "workmanship_warranty_months"
>;

/** Returns the existing handover when there is one, so a double tap cannot create two. */
export function openHandover(quote: Quote): Promise<Handover> {
  return db.transaction("rw", db.handovers, db.load_audits, async () => {
    const existing = await db.handovers
      .where("quote_id")
      .equals(quote.id)
      .filter((h) => !h.deleted_at)
      .first();
    if (existing) return existing;

    // The audit has the latest address when it was corrected after quoting.
    const audit = quote.audit_id ? await db.load_audits.get(quote.audit_id) : undefined;
    return createRecord<Handover>(db.handovers, {
      quote_id: quote.id,
      client_name: quote.client_name,
      client_phone: quote.client_phone,
      job_type: quote.job_type,
      job_description: quote.job_description,
      site_address: audit?.site_address || quote.site_address,
      equipment: quote.items
        .filter((item) => SERIALISED.includes(item.category))
        .map((item) => ({
          id: item.id,
          category: item.category,
          description: item.description,
          supplier_name: "",
          serial_numbers: Array<string>(item.quantity).fill(""),
        })),
      approved_loads: quote.loads,
      workmanship_warranty_months: DEFAULT_WARRANTY_MONTHS[quote.job_type],
      signed_terms: null,
      signature_data_url: null,
      signed_by: null,
      signed_at: null,
    });
  });
}

/** Optional in general work: something fitted that has its own supplier or serial number. */
export function newEquipment(): InstalledEquipment {
  return {
    id: crypto.randomUUID(),
    category: "other",
    description: "",
    supplier_name: "",
    serial_numbers: [""],
  };
}

/** Has no effect once the client has signed. */
export function updateHandover(
  id: string,
  change: (current: Handover) => Partial<HandoverInputs>,
): Promise<void> {
  return updateRecord(db.handovers, id, (current) => (current.signed_at ? {} : change(current)));
}

export function signHandover(
  id: string,
  signature: { signed_by: string; signature_data_url: string },
): Promise<void> {
  return updateRecord(db.handovers, id, (current) =>
    current.signed_at
      ? {}
      : {
          ...signature,
          signed_terms: handoverTerms(current),
          signed_at: new Date().toISOString(),
        },
  );
}

/** Discards the signature, because the client signed the earlier version. */
export function reopenHandover(id: string): Promise<void> {
  return updateRecord(db.handovers, id, {
    signed_terms: null,
    signature_data_url: null,
    signed_by: null,
    signed_at: null,
  });
}

export async function deleteHandover(id: string): Promise<void> {
  await db.transaction("rw", db.handovers, db.photos, async () => {
    for (const photo of await getPhotos(id)) await softDeleteRecord(db.photos, photo.id);
    await softDeleteRecord(db.handovers, id);
  });
}

export function getPhotos(handoverId: string): Promise<SitePhoto[]> {
  return db.photos
    .where("handover_id")
    .equals(handoverId)
    .filter((p) => !p.deleted_at)
    .toArray();
}

/**
 * Keeps one photo of each kind. A retake is a new record, so an uploaded image never changes and
 * other devices know to fetch the new one.
 */
export async function savePhoto(handoverId: string, kind: PhotoKind, blob: Blob): Promise<void> {
  await db.transaction("rw", db.photos, async () => {
    const existing = (await getPhotos(handoverId)).find((p) => p.kind === kind);
    if (existing) await softDeleteRecord(db.photos, existing.id);
    await createRecord<SitePhoto>(db.photos, { handover_id: handoverId, kind, blob });
  });
}

/** Must be fixed before the client signs. */
export function handoverProblems(handover: Omit<Handover, keyof SyncFields>): string[] {
  const problems: string[] = [];
  if (handover.job_type === "general" && !handover.job_description.trim()) {
    problems.push("Describe the work done.");
  }
  if (handover.equipment.some((e) => !e.description.trim())) {
    problems.push("Name every installed item.");
  }
  const serials = handover.equipment
    .flatMap((e) => e.serial_numbers.map(normalise))
    .filter(Boolean);
  const repeated = serials.find((serial, index) => serials.indexOf(serial) !== index);
  if (repeated) problems.push(`Serial number ${repeated} is entered twice.`);
  for (const category of ["inverter", "battery"] as const) {
    const incomplete = handover.equipment.some(
      (e) => e.category === category && e.serial_numbers.some((s) => !normalise(s)),
    );
    if (incomplete) problems.push(`Enter every ${category} serial number.`);
  }
  return problems;
}

/** Worth doing, but they do not block signing. */
export function handoverReminders(handover: Handover, photoCount: number): string[] {
  const missingSerials =
    handover.job_type === "solar" &&
    handover.equipment
      .filter((e) => e.category !== "inverter" && e.category !== "battery")
      .some((e) => e.serial_numbers.some((s) => !normalise(s)));
  return [
    missingSerials && "Some panel or controller serial numbers are blank.",
    handover.equipment.some((e) => !e.supplier_name.trim()) && "Some supplier names are blank.",
    photoCount < PHOTO_KINDS[handover.job_type].length && "Some site photos are missing.",
  ].filter((text): text is string => Boolean(text));
}

/** Finds a handover by client, supplier, equipment or any part of a serial number. */
export function matchesSearch(handover: Handover, query: string): boolean {
  const wanted = normalise(query);
  return [
    handover.client_name,
    handover.job_description,
    ...handover.equipment.flatMap((e) => [e.description, e.supplier_name, ...e.serial_numbers]),
  ].some((text) => normalise(text).includes(wanted));
}

function normalise(text: string): string {
  return text.trim().toUpperCase();
}
