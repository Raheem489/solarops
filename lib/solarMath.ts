/**
 * Sizing and payback engine. Pure functions: no storage, network or UI.
 * Results are unrounded except the recommended inverter size; round for display only.
 */

export type BatteryChemistry = "LiFePO4" | "LeadAcid";
export type Region = "south" | "central" | "north";

export const POWER_FACTOR = 0.8;
export const INVERTER_HEADROOM = 0.25;
/** Short-term overload most inverters tolerate, as a multiple of rated output. */
export const INVERTER_SURGE_MULTIPLE = 2;
export const SOLAR_SYSTEM_EFFICIENCY = 0.8;

export const DEPTH_OF_DISCHARGE: Record<BatteryChemistry, number> = {
  LiFePO4: 0.85,
  LeadAcid: 0.5,
};

export const PEAK_SUN_HOURS: Record<Region, number> = {
  south: 4.5,
  central: 5,
  north: 5.5,
};

/** Day and night are each treated as a 12-hour window. */
export const WINDOW_HOURS = 12;

/** Common single-unit ratings. Larger systems are built from parallel units in 10kVA steps. */
export const STANDARD_INVERTER_KVA = [1.5, 2.5, 3.5, 5, 6, 8, 10, 12, 15, 20];

export interface LoadItem {
  appliance_id: string;
  name: string;
  running_watts: number;
  surge_watts: number;
  quantity: number;
  /** Equivalent full-load hours inside each 12-hour window. */
  day_hours: number;
  night_hours: number;
}

export interface SizingOptions {
  chemistry: BatteryChemistry;
  autonomyHours: number;
  region: Region;
  /** Overrides the regional default, e.g. from a site-specific solar survey. */
  peakSunHours?: number;
}

export interface SystemSizing {
  runningWatts: number;
  /** Everything running while the single hardest-starting motor starts. Used for sizing. */
  peakSurgeWatts: number;
  /** Everything starting at once, e.g. when power returns after an outage. */
  simultaneousSurgeWatts: number;
  dayEnergyKwh: number;
  nightEnergyKwh: number;
  dailyEnergyKwh: number;
  requiredInverterKva: number;
  recommendedInverterKva: number;
  /** True when motor starting, not running load, decided the inverter size. */
  inverterSizedBySurge: boolean;
  /** Energy the loads draw during the autonomy period. */
  autonomyEnergyKwh: number;
  /** Nameplate capacity needed to supply that energy within the allowed discharge depth. */
  batteryKwh: number;
  solarArrayKw: number;
}

export function sizeSystem(items: LoadItem[], options: SizingOptions): SystemSizing {
  items.forEach(assertValidItem);
  const { chemistry, autonomyHours, region } = options;
  const peakSunHours = options.peakSunHours ?? PEAK_SUN_HOURS[region];
  assertRange("Autonomy hours", autonomyHours, 0, Infinity);
  if (!(peakSunHours > 0 && peakSunHours <= 24)) {
    throw new RangeError("Peak sun hours must be above 0 and at most 24");
  }

  const runningWatts = sum(items, (i) => i.running_watts * i.quantity);
  const simultaneousSurgeWatts = runningWatts + sum(items, (i) => startingExtra(i) * i.quantity);
  const largestStart = Math.max(0, ...items.filter((i) => i.quantity > 0).map(startingExtra));
  const peakSurgeWatts = runningWatts + largestStart;

  const dayEnergyKwh = sum(items, (i) => kwh(i, i.day_hours));
  const nightEnergyKwh = sum(items, (i) => kwh(i, i.night_hours));
  const dailyEnergyKwh = dayEnergyKwh + nightEnergyKwh;

  const kvaForRunning = (runningWatts * (1 + INVERTER_HEADROOM)) / POWER_FACTOR / 1000;
  const kvaForSurge = peakSurgeWatts / INVERTER_SURGE_MULTIPLE / POWER_FACTOR / 1000;
  const requiredInverterKva = Math.max(kvaForRunning, kvaForSurge);

  const autonomyEnergyKwh = sum(items, (i) => kwh(i, hoursDuringAutonomy(i, autonomyHours)));

  return {
    runningWatts,
    peakSurgeWatts,
    simultaneousSurgeWatts,
    dayEnergyKwh,
    nightEnergyKwh,
    dailyEnergyKwh,
    requiredInverterKva,
    recommendedInverterKva: nextStandardInverter(requiredInverterKva),
    inverterSizedBySurge: kvaForSurge > kvaForRunning,
    autonomyEnergyKwh,
    batteryKwh: autonomyEnergyKwh / DEPTH_OF_DISCHARGE[chemistry],
    solarArrayKw: dailyEnergyKwh / (peakSunHours * SOLAR_SYSTEM_EFFICIENCY),
  };
}

export interface PaybackInput {
  systemCostNgn: number;
  /** What the client actually spends on petrol or diesel now. */
  weeklyFuelSpendNgn: number;
  gridHoursPerDay: number;
  /** Battery autonomy of the proposed system. */
  autonomyHours: number;
}

export interface Payback {
  /** Share of generator use the solar system replaces, 0 to 1. */
  fuelReplacedFraction: number;
  monthlySavingsNgn: number;
  annualSavingsNgn: number;
  /** Null when there are no savings, so the system never pays back through fuel. */
  paybackMonths: number | null;
}

/**
 * Solar covers the 12 daylight hours plus the battery autonomy. If the daily outage is longer,
 * the generator still runs for the rest, and only the covered share counts as savings.
 */
export function calculatePayback(input: PaybackInput): Payback {
  const { systemCostNgn, weeklyFuelSpendNgn, gridHoursPerDay, autonomyHours } = input;
  assertRange("System cost", systemCostNgn, 0, Infinity);
  assertRange("Weekly fuel spend", weeklyFuelSpendNgn, 0, Infinity);
  assertRange("Grid hours", gridHoursPerDay, 0, 24);
  assertRange("Autonomy hours", autonomyHours, 0, Infinity);

  const outageHours = 24 - gridHoursPerDay;
  const coveredHours = WINDOW_HOURS + autonomyHours;
  const fuelReplacedFraction = outageHours === 0 ? 0 : Math.min(1, coveredHours / outageHours);

  const annualSavingsNgn = weeklyFuelSpendNgn * 52 * fuelReplacedFraction;
  const monthlySavingsNgn = annualSavingsNgn / 12;
  return {
    fuelReplacedFraction,
    monthlySavingsNgn,
    annualSavingsNgn,
    paybackMonths: monthlySavingsNgn > 0 ? systemCostNgn / monthlySavingsNgn : null,
  };
}

/**
 * Hours an appliance runs on battery, assuming the period starts at dusk and that all its usage
 * falls inside the period. This is the worst case, so a short autonomy is never undersized.
 */
function hoursDuringAutonomy(item: LoadItem, autonomyHours: number): number {
  const fullDays = Math.floor(autonomyHours / 24);
  const remainder = autonomyHours % 24;
  const nightPart = Math.min(remainder, WINDOW_HOURS);
  const dayPart = remainder - nightPart;
  return (
    fullDays * (item.day_hours + item.night_hours) +
    Math.min(item.night_hours, nightPart) +
    Math.min(item.day_hours, dayPart)
  );
}

function nextStandardInverter(kva: number): number {
  if (kva === 0) return 0;
  const target = kva - 1e-9; // keeps an exact 5kVA from becoming 6 through float error
  return STANDARD_INVERTER_KVA.find((size) => size >= target) ?? Math.ceil(target / 10) * 10;
}

/** Extra watts one unit draws while starting. */
function startingExtra(item: LoadItem): number {
  return Math.max(0, item.surge_watts - item.running_watts);
}

function kwh(item: LoadItem, hours: number): number {
  return (item.running_watts * item.quantity * hours) / 1000;
}

function sum<T>(list: T[], value: (entry: T) => number): number {
  return list.reduce((total, entry) => total + value(entry), 0);
}

function assertValidItem(item: LoadItem): void {
  assertRange(`${item.name}: running watts`, item.running_watts, 0, Infinity);
  assertRange(`${item.name}: surge watts`, item.surge_watts, 0, Infinity);
  assertRange(`${item.name}: day hours`, item.day_hours, 0, WINDOW_HOURS);
  assertRange(`${item.name}: night hours`, item.night_hours, 0, WINDOW_HOURS);
  if (!Number.isInteger(item.quantity) || item.quantity < 0) {
    throw new RangeError(`${item.name}: quantity must be a whole number, 0 or more`);
  }
}

function assertRange(label: string, value: number, min: number, max: number): void {
  if (!Number.isFinite(value) || value < min || value > max) {
    const range = max === Infinity ? `${min} or more` : `between ${min} and ${max}`;
    throw new RangeError(`${label} must be ${range}`);
  }
}
