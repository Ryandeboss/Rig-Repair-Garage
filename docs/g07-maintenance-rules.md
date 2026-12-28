# G07 — Maintenance record rules

Mock development only. Service visits are separate from odometer readings. Nothing here diagnoses component condition or claims manufacturer approval.

## Data and validation

- A visit has a truck, real calendar date (not future in local mock date policy), nullable mileage (nonnegative safe integer), optional engine hours (nullable finite nonnegative number, fractions allowed), optional shop, cost in whole nonnegative cents, notes and at least one service item. Null mileage means unknown, not zero. Visit mileage is historical evidence and does not alter the truck's current odometer; it is not required to match the reading sequence.
- Each item links to a component belonging to that truck and has a nonblank service action, optional part brand/number and notes. Action matching is exact after lowercasing, trimming and collapsing whitespace; no semantic matching or inferred service equivalence. One component/action pair per visit; different actions on the same component are allowed. No fixed action catalog yet.
- New trucks start without components; createComponent(truckId, {name, category}) registers an explicit component with a truck-scoped ID before saving service items. Component creation is a separate operation, not part of visit atomicity.
- Every row and field must validate before the mock writes a single visit. Invalid rows leave the full visit unchanged. Persistent database transaction/constraints remain G15.
- Full history includes original and superseding records. correctVisit replaces a whole active visit with a new ID and reason; include every item that should remain. Removed items no longer contribute to the baseline. Stale/foreign correction targets reject. listActiveVisits filters old versions; getVisit can fetch an original for auditing.
- For a component/action pair, getServiceBaseline returns the latest active matching visit by service date (same-day ties by acceptance order). Unknown mileage/hours stay null rather than falling back to an older service. A correction only changes matching service baselines, including removed items falling back to the next matching record. G10 calculates due status, not G07. Stable insertion order must be preserved by future API.
- createVisit and correctVisit require a caller-provided requestId. Reuse the same ID and identical normalized payload for duplicate submission/retry; receive the original saved result. Reusing a key on the same truck with a different payload or operation rejects. New intent uses a new key (e.g. crypto.randomUUID()). Failed validation does not consume a key. Mock keys reset on reload; durable idempotency and concurrent DB protection remain G15.

## For G08/G09

```ts
const garage = useGarageActions(); // inside a React component
const components = await garage.listComponents('blue-cascadia');
const requestId = crypto.randomUUID(); // retain for retry/double submit
const input = {
  servicedOn: '2026-12-15',
  mileage: 815000,
  shop: 'Fictional demo shop',
  costCents: 35000,
  items: [
    { componentId: 'blue-engine-oil', action: 'replace', partBrand: 'Demo brand' },
    { componentId: 'blue-fuel-filter', action: 'replace' },
  ],
};
const visit = await garage.createVisit('blue-cascadia', input, requestId);
const corrected = await garage.correctVisit('blue-cascadia', visit.id, {
  ...input, costCents: 34000, correctionReason: 'Incorrect invoice amount',
}, crypto.randomUUID());
const history = await garage.listActiveVisits('blue-cascadia');
const baseline = await garage.getServiceBaseline('blue-cascadia', 'blue-engine-oil', 'replace');
```

Handle rejected promises, retain all item rows, disable repeat submit while saving, refresh related views after successful write. Retain correction reason and show audit history clearly. New truck component registration needs an appropriate UI or explicit test setup. No screen changes in this milestone.

Run npm ci, npm run lint, npm run typecheck, npm run test:run, npm run build.
