# G02 shared data contracts

Development only: two fictional trucks and sample maintenance records. No customer data, no manufacturer-verified intervals, no mechanical health diagnosis. The singleton mock adapter stores changes in memory until refresh; tests use a separate factory instance.

## For frontend contributors

Import `useGarageActions` from the Garage hooks directory for form actions and scoped data reads. Continue using `useTrucks` for the G03a selector. All repository operations return promises, return independent snapshots, and reject invalid inputs/unknown truck IDs. Handle rejected promises and keep form values on failure. Do not import fixtures into screens. No UI changes are included here.

```ts
const garage = useGarageActions(); // inside a React component
const trucks = await garage.listTrucks();
const truck = await garage.createTruck({
  name: 'Demo truck', year: 2020, make: 'Kenworth', model: 'T680', engine: null,
});
await garage.updateTruck(truck.id, {
  name: 'Updated demo', year: 2020, make: 'Kenworth', model: 'T680', engine: null,
});
const visits = await garage.listVisits(truck.id); // []
```

Use getTruck(id) for direct record access; listReadings/listComponents/listVisits/listPlans/listRecommendations all take truckId. TruckInput is a full profile payload, not a partial patch. Name, make, model and year required; engine nullable; optional VIN, nickname, transmission and photo URL. ID and mileage cannot be edited via profile update. New trucks have null mileage and empty histories. The current useTrucks hook reads on mount; a future form integration must reload after a successful write (no reactive mutation integration yet).

```ts
await garage.createRecommendation('blue-cascadia', {
  componentId: 'blue-fuel-filter',
  text: 'Fictional example only',
  recordedOn: '2026-12-01',
  author: 'Demo expert',
  priority: 'routine',
  source: { kind: 'expert', label: 'Fictional example', fictional: true },
});
```

Sources distinguish owner/manufacturer/expert/RRC estimate. Mock recommendations require a nonempty source and fictional=true. Never present these examples as actual advice.

## Ownership and next tickets

G02 defines Truck, MileageReading, Component, ServiceVisit, ServiceItem, MaintenancePlan and Recommendation, plus Source and ServiceTarget. Includes scoped reads for all record types, profile create/update, recommendation create for source validation, and fictional linked histories. G05 now implements writing dated readings, corrections and selecting latest; see [G05 mileage rules](g05-mileage-rules.md). G07 implements visit/item writes, atomicity and corrections; see [G07 maintenance rules](g07-maintenance-rules.md). G10 implements plan writes and due status rules; see [G10 timing rules](g10-timing-rules.md). These are intentionally not implemented by generic CRUD that could bypass domain rules. Authentication, durable storage, server validation and owner isolation are later G12–G15. Truck scoping here is not security.

Run npm ci, npm run lint, npm run typecheck, npm run test:run, npm run build. Tests cover base fixture IDs, scoped reads, profile writes, unknown IDs, independent snapshots and mandatory fictional recommendation sources.
