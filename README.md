# SolarOps NG

Offline-first load sizing, quoting and handover for Nigerian solar installers.

```bash
npm install
npm run dev
```

Checks: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Structure

Folders marked with a phase do not exist yet.

```
app/                  Routes: load-calc, quotes, handovers, settings (Phase 2-3)
components/ui/        shadcn/ui primitives, 44px minimum touch target
components/<feature>/ Feature components
data/appliances.json  Built-in appliance library
lib/solarMath.ts      Sizing and generator payback engine (pure functions)
lib/currency.ts       Naira formatting
lib/db/schema.ts      Dexie tables, indexes and appliance seeding
lib/db/records.ts     Create, update and soft-delete helpers; all writes go through these
lib/pdf/              Quote and handover PDFs (Phase 3)
lib/sync/             Supabase client and sync worker (Phase 4)
types/models.ts       Stored record types
tests/                Vitest
```

## Sizing rules

- **Inverter:** the larger of running watts + 25% at 0.8 power factor, and peak surge ÷ 2
  (assumes the inverter tolerates 2x surge), rounded up to a standard size.
- **Peak surge:** everything running while the single hardest-starting motor starts.
  The all-at-once figure is also returned as `simultaneousSurgeWatts`.
- **Battery:** energy drawn during the autonomy period, starting at dusk, ÷ depth of discharge
  (LiFePO4 85%, tubular/gel 50%). Inverter conversion loss is not included.
- **Solar array:** daily energy ÷ (peak sun hours × 80%). South 4.5, central 5.0, north 5.5.
- **Payback:** solar covers 12 daylight hours plus battery autonomy. If the daily outage is longer,
  only the covered share of fuel spend counts as savings.
- **Hours** are equivalent full-load hours. A freezer is plugged in all day, but its compressor
  runs for only part of it.
