import { describe, expect, it } from "vitest";

import { calculatePayback, sizeSystem, type LoadItem, type SizingOptions } from "@/lib/solarMath";

const options: SizingOptions = { chemistry: "LiFePO4", autonomyHours: 12, region: "south" };

function item(overrides: Partial<LoadItem>): LoadItem {
  return {
    appliance_id: "x",
    name: "Test load",
    running_watts: 1000,
    surge_watts: 1000,
    quantity: 1,
    day_hours: 0,
    night_hours: 0,
    ...overrides,
  };
}

const fans = item({ running_watts: 75, surge_watts: 75, quantity: 4, day_hours: 6, night_hours: 10 });
const freezer = item({ running_watts: 180, surge_watts: 900, day_hours: 5, night_hours: 4 });
const inverterAc = item({ running_watts: 1200, surge_watts: 1600, day_hours: 2, night_hours: 6 });
const pump = item({ running_watts: 750, surge_watts: 2500, day_hours: 1 });

describe("sizeSystem", () => {
  it("sizes a typical 3-bedroom home (worked by hand)", () => {
    const s = sizeSystem([fans, freezer, inverterAc, pump], options);
    expect(s.runningWatts).toBe(2430);
    expect(s.peakSurgeWatts).toBe(2430 + 1750);
    expect(s.simultaneousSurgeWatts).toBe(300 + 900 + 1600 + 2500);
    expect(s.dayEnergyKwh).toBeCloseTo(1.8 + 0.9 + 2.4 + 0.75);
    expect(s.nightEnergyKwh).toBeCloseTo(3 + 0.72 + 7.2);
    expect(s.dailyEnergyKwh).toBeCloseTo(16.77);
    expect(s.requiredInverterKva).toBeCloseTo(3.797, 3);
    expect(s.recommendedInverterKva).toBe(5);
    expect(s.inverterSizedBySurge).toBe(false);
    expect(s.batteryKwh).toBeCloseTo(12.847, 3);
    expect(s.solarArrayKw).toBeCloseTo(4.658, 3);
  });

  it("lets motor surge decide the inverter when running load alone would undersize it", () => {
    const s = sizeSystem([pump], options);
    expect(s.requiredInverterKva).toBeCloseTo(1.5625);
    expect(s.recommendedInverterKva).toBe(2.5);
    expect(s.inverterSizedBySurge).toBe(true);
  });

  it("counts one motor starting at a time, but reports the all-at-once surge", () => {
    const s = sizeSystem([{ ...pump, quantity: 2 }], options);
    expect(s.peakSurgeWatts).toBe(3250);
    expect(s.simultaneousSurgeWatts).toBe(5000);
  });

  it("ignores the surge of a zero-quantity item", () => {
    expect(sizeSystem([{ ...pump, quantity: 0 }], options).peakSurgeWatts).toBe(0);
  });

  it("treats a surge below running watts as no surge", () => {
    expect(sizeSystem([item({ surge_watts: 0 })], options).peakSurgeWatts).toBe(1000);
  });

  it.each([
    [3200, 5], // exactly 5kVA stays at 5
    [3201, 6],
    [12800, 20],
    [12801, 30], // parallel units
    [0, 0],
  ])("%i W running gives a %d kVA inverter", (watts, kva) => {
    const s = sizeSystem([item({ running_watts: watts, surge_watts: watts })], options);
    expect(s.recommendedInverterKva).toBe(kva);
  });

  it("applies depth of discharge by chemistry", () => {
    const load = [item({ night_hours: 8.5 })];
    expect(sizeSystem(load, options).batteryKwh).toBeCloseTo(10);
    expect(sizeSystem(load, { ...options, chemistry: "LeadAcid" }).batteryKwh).toBeCloseTo(17);
  });

  it.each([
    [0, 0],
    [4, 4], // capped by autonomy
    [12, 6], // whole night
    [15, 9], // night plus 3 day hours
    [24, 11], // full day
    [36, 17], // full day plus a night
  ])("%i h autonomy draws %i kWh from a 1kW load used 5h day, 6h night", (autonomyHours, kwh) => {
    const s = sizeSystem([item({ day_hours: 5, night_hours: 6 })], { ...options, autonomyHours });
    expect(s.autonomyEnergyKwh).toBeCloseTo(kwh);
  });

  it("needs less array in the north, and accepts a surveyed sun-hours figure", () => {
    const load = [item({ day_hours: 11, night_hours: 11 })];
    expect(sizeSystem(load, options).solarArrayKw).toBeCloseTo(22 / 3.6);
    expect(sizeSystem(load, { ...options, region: "north" }).solarArrayKw).toBeCloseTo(5);
    expect(sizeSystem(load, { ...options, peakSunHours: 4 }).solarArrayKw).toBeCloseTo(6.875);
  });

  it("returns zeros for an empty audit", () => {
    expect(sizeSystem([], options)).toMatchObject({
      peakSurgeWatts: 0,
      recommendedInverterKva: 0,
      batteryKwh: 0,
      solarArrayKw: 0,
    });
  });

  it.each([
    { running_watts: NaN },
    { running_watts: -1 },
    { surge_watts: Infinity },
    { quantity: 1.5 },
    { quantity: -1 },
    { day_hours: 13 },
    { night_hours: 13 },
  ])("rejects invalid item %o", (bad) => {
    expect(() => sizeSystem([item(bad)], options)).toThrow(RangeError);
  });

  it("rejects invalid options", () => {
    expect(() => sizeSystem([], { ...options, peakSunHours: 0 })).toThrow(RangeError);
    expect(() => sizeSystem([], { ...options, autonomyHours: -1 })).toThrow(RangeError);
  });
});

describe("calculatePayback", () => {
  const input = {
    systemCostNgn: 5_200_000,
    weeklyFuelSpendNgn: 60_000,
    gridHoursPerDay: 6,
    autonomyHours: 12,
  };

  it("counts all fuel as saved when the system covers the whole outage", () => {
    const p = calculatePayback(input);
    expect(p.fuelReplacedFraction).toBe(1);
    expect(p.annualSavingsNgn).toBe(3_120_000);
    expect(p.monthlySavingsNgn).toBe(260_000);
    expect(p.paybackMonths).toBeCloseTo(20);
  });

  it("counts only the covered share when the outage outlasts the battery", () => {
    const p = calculatePayback({ ...input, gridHoursPerDay: 0, autonomyHours: 6 });
    expect(p.fuelReplacedFraction).toBe(0.75);
    expect(p.paybackMonths).toBeCloseTo(26.667, 3);
  });

  it("has no payback without fuel spend, or with 24-hour grid", () => {
    expect(calculatePayback({ ...input, weeklyFuelSpendNgn: 0 }).paybackMonths).toBeNull();
    expect(calculatePayback({ ...input, gridHoursPerDay: 24 }).paybackMonths).toBeNull();
  });

  it.each([{ gridHoursPerDay: 25 }, { weeklyFuelSpendNgn: -1 }, { systemCostNgn: NaN }])(
    "rejects %o",
    (bad) => {
      expect(() => calculatePayback({ ...input, ...bad })).toThrow(RangeError);
    },
  );
});
