import type { Profile, Trade } from "@/types/models";

export const TRADES: { value: Trade; label: string }[] = [
  { value: "solar", label: "Solar and inverter" },
  { value: "electrical", label: "Electrical" },
  { value: "plumbing", label: "Plumbing" },
  { value: "cooling", label: "AC and refrigeration" },
  { value: "painting", label: "Painting" },
  { value: "tiling", label: "Tiling" },
  { value: "carpentry", label: "Carpentry and furniture" },
  { value: "welding", label: "Welding and metalwork" },
  { value: "building", label: "Building and masonry" },
  { value: "other", label: "Other trade" },
];

/** Solar work gets the load calculator and needs a dollar rate. */
export function doesSolar(profile: Pick<Profile, "trades"> | null | undefined): boolean {
  return profile?.trades.includes("solar") ?? false;
}

/** Starting values for a new profile. Solar prices follow the dollar, so those quotes are brief. */
export function tradeDefaults(
  trades: Trade[],
): Pick<Profile, "quote_validity_hours" | "default_payment_milestones"> {
  return trades.includes("solar")
    ? {
        quote_validity_hours: 24,
        default_payment_milestones:
          "70% upfront (hardware procurement), 20% on delivery, 10% on commissioning",
      }
    : {
        quote_validity_hours: 168,
        default_payment_milestones: "70% upfront for materials, 30% on completion",
      };
}
