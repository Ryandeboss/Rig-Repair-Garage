# G05 — Mileage rules

Mock development only. Each truck has its own dated odometer history; service visits never contribute to current mileage. No changes to G03/G06 UI, real data, auth or hosting.

## Input and behavior

- Date is a real YYYY-MM-DD calendar date, not later than the local current day in the mock. Tests inject the current day. Server date policy is deferred to G13.
- Mileage is a nonnegative safe integer in miles, including zero. Optional engine hours are null or a nonnegative finite number within safe numeric range; fractional hours are allowed.
- An ordinary reading must fit the nearest chronological active mileage neighbors, and known hours neighbors when hours are entered. Backdated readings may be saved without replacing a newer reading. Same-day ties use last accepted insertion order; new ordinary same-day readings cannot decrease.
- Explicit corrections name an active reading from the same truck and require a nonblank reason. The original is retained, linked via correctsReadingId, and excluded from current calculations. A correction may change the date or lower mileage/hours, including below a previous reading, because it is an explicit audited override. G06 must clearly confirm such corrections. This is not an odometer replacement/rollover model.
- Latest means most recent active reading date, not greatest mileage or most recently entered historical record. Same-day ties use insertion order, including corrections. The current projection contains mileage, mileageRecordedOn and engineHours from that reading; unknown hours remain null rather than inventing a value. A new truck with no readings returns nulls.
- listReadings returns full audit history in ascending date order (including superseded records); use activeReadings(history) to filter them, or label them as superseded in history. getLatestReading returns just the current active record or null. Future API must preserve stable insertion order (e.g. server sequence) for ties.
- Profile updates cannot edit mileage; record it through the dedicated functions. Writes validate before changing state; missing truck or foreign/stale correction IDs reject. Mock data resets on refresh, and UI must refresh its data after saving. Durable writes, authorization and retry keys are future tickets.

## Examples for G06

```ts
const garage = useGarageActions(); // inside a React component
const result = await garage.addReading('blue-cascadia', {
  recordedOn: '2026-12-15', mileage: 815000, engineHours: null,
});
console.log(result.truck.mileage); // 815000
const corrected = await garage.correctReading('blue-cascadia', result.reading.id, {
  recordedOn: '2026-12-15', mileage: 814500, engineHours: null,
  correctionReason: 'Incorrect odometer transcription',
});
console.log(corrected.truck.mileage); // 814500
```

Use result.truck or reload the overview after success; retain form input if the promise rejects. UI confirmation, saving state, cancellation and history display are Ibrahim's G06.
