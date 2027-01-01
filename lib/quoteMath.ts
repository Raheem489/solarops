import type { BatteryChemistry, SystemSizing } from "@/lib/solarMath";
import type { BomItem } from "@/types/models";

/** Pure quote functions: equipment list and pricing. */

export const PANEL_WATTS = 550;

/** Nominal battery module by system voltage. Lead-acid is wired in series strings of 12V units. */
const LITHIUM_MODULE_KWH: Record<number, number> = { 12: 1.28, 24: 2.56, 48: 5.12 };
const LEAD_ACID_KWH = 2.64; // 12V 220Ah

const MPPT_AMPS = [30, 40, 60, 80, 100, 120];
/** Margin for irradiance peaks above the panels' rated output. */
const MPPT_MARGIN = 1.25;

export type BomSpec = Pick<BomItem, "category" | "description" | "quantity">;

/** Equipment needed to meet a sizing. Prices are left to the installer. */
export function buildBom(sizing: SystemSizing, chemistry: BatteryChemistry): BomSpec[] {
  const kva = sizing.recommendedInverterKva;
  if (kva === 0) return [];
  const volts = kva <= 1.5 ? 12 : kva <= 3.5 ? 24 : 48;
  const bom: BomSpec[] = [];

  // Above 20kVA the sizing engine works in 10kVA steps, built from parallel units.
  const units = kva > 20 ? kva / 10 : 1;
  bom.push({
    category: "inverter",
    description: `${kva / units}kVA ${volts}V inverter`,
    quantity: units,
  });

  if (sizing.batteryKwh > 0) {
    if (chemistry === "LiFePO4") {
      const moduleKwh = LITHIUM_MODULE_KWH[volts];
      bom.push({
        category: "battery",
        description: `${moduleKwh}kWh ${volts}V LiFePO4 battery`,
        quantity: ceil(sizing.batteryKwh / moduleKwh),
      });
    } else {
      const perString = volts / 12;
      bom.push({
        category: "battery",
        description: "12V 220Ah tubular battery",
        quantity: ceil(sizing.batteryKwh / (LEAD_ACID_KWH * perString)) * perString,
      });
    }
  }

  const panels = ceil((sizing.solarArrayKw * 1000) / PANEL_WATTS);
  if (panels > 0) {
    bom.push({ category: "panel", description: `${PANEL_WATTS}W solar panel`, quantity: panels });

    const amps = ((panels * PANEL_WATTS) / volts) * MPPT_MARGIN;
    const single = MPPT_AMPS.find((size) => size >= amps);
    const size = single ?? MPPT_AMPS[MPPT_AMPS.length - 1];
    bom.push({
      category: "charge_controller",
      description: `${size}A ${volts}V MPPT charge controller`,
      quantity: single ? 1 : ceil(amps / size),
    });
  }
  return bom;
}

export interface PricingInput {
  items: Pick<BomItem, "category" | "quantity" | "unit_price" | "currency">[];
  usd_to_ngn_rate: number;
  fx_buffer_percentage: number;
  bos_percentage: number;
}

export interface Pricing {
  /** Rate after the safety buffer. */
  effectiveRate: number;
  /** Everything except labour lines. */
  equipmentNgn: number;
  labourNgn: number;
  /** Cables, breakers, mounting and workmanship, as a percentage of equipment. */
  bosNgn: number;
  totalNgn: number;
}

export function priceQuote(quote: PricingInput): Pricing {
  const effectiveRate = quote.usd_to_ngn_rate * (1 + quote.fx_buffer_percentage / 100);
  let equipmentNgn = 0;
  let labourNgn = 0;
  for (const item of quote.items) {
    if (item.category === "labour") labourNgn += lineTotal(item, effectiveRate);
    else equipmentNgn += lineTotal(item, effectiveRate);
  }
  const bosNgn = Math.round((equipmentNgn * quote.bos_percentage) / 100);
  return {
    effectiveRate,
    equipmentNgn,
    labourNgn,
    bosNgn,
    totalNgn: equipmentNgn + labourNgn + bosNgn,
  };
}

/** Whole naira, so that on a printed quote unit price x quantity always equals the line total. */
export function unitPriceNgn(
  item: Pick<BomItem, "unit_price" | "currency">,
  effectiveRate: number,
): number {
  return Math.round(item.currency === "USD" ? item.unit_price * effectiveRate : item.unit_price);
}

export function lineTotal(
  item: Pick<BomItem, "quantity" | "unit_price" | "currency">,
  effectiveRate: number,
): number {
  return Math.round(unitPriceNgn(item, effectiveRate) * item.quantity);
}

/** Rounds up, ignoring float error so that an exact fit does not add a unit. */
function ceil(value: number): number {
  return Math.ceil(value - 1e-9);
}
