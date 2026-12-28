# G10 — Maintenance timing rules

Timing only, not physical condition, safety certification or diagnosis. All mock sources must be explicitly fictional. There are no manufacturer-verified service schedules in this demo.

## Plans and matching

A plan has a truck, component, exact normalized service action, target, explicit due-soon window and source. One rule per truck/component/action/unit (miles, days or engine-hours); multiple rules in different units or actions can coexist. An interval and absolute date share the days unit. Use updatePlan to change an existing rule. Sources retain kind, label and optional reference and must be fictional=true in mock mode. No default interval or threshold is inferred.

Intervals require positive quantities: whole miles/days, finite fractional hours allowed. Absolute numeric targets and windows are nonnegative; dates are real YYYY-MM-DD. Windows use the same unit as the rule and may be zero. No assumed maximum interval; unsupported computed dates/numeric overflow yield Unknown.

- Interval: use only the latest active matching service from G07, then add the interval. Never use an unrelated action or an older service just because it has a number. Missing service date/value or current value => Unknown. Mileage/hours reading predating service or below the matching baseline => Unknown, not Not due. Current hours are from the latest G05 reading; never invent hours or mileage.
- Absolute target: compare directly to the recorded mileage/hours or evaluation date, without requiring a service baseline. Absolute targets do not auto-reset after service; edit the target explicitly.
- Calendar calculations use UTC day arithmetic over local calendar-date strings, avoiding daylight-saving time shifts; days are literal days, not months. Current date comes from mock clock injection. Mileage/hour status is as of the latest recorded reading, not real-time telematics.
- Remaining = target minus current. At or past target => Due. Positive remaining at or within explicit window => Due soon. Outside window => Not due. Missing/invalid inputs => Unknown. Fractional hours use a tiny bounded floating-point comparison tolerance.
- Component aggregate precedence: Due > Due soon > Unknown > Not due. A known due rule wins even if another is unknown. A known due-soon warning stays visible, with hasUnknownRules=true if any other rule is unknown. No rules => Unknown. Never claim all-clear with missing configured rule data.
- Return each rule with baseline, unit, target, current reading/date, elapsed/remaining, source and reason. Values are null when not computable. Date-only plans never produce mileage. Re-evaluate after mileage changes or service corrections; no cached due state.

## Frontend examples (G11, later G16)

```ts
const garage = useGarageActions(); // inside React component
const plan = await garage.createPlan('blue-cascadia', {
  componentId: 'blue-engine-oil',
  action: 'replace',
  target: { mode: 'interval', measure: 'days', amount: 90 },
  dueSoonWithin: 7,
  source: { kind: 'owner', label: 'Fictional demo interval', fictional: true },
});
const result = await garage.getPlanTiming('blue-cascadia', plan.id);
const cards = await garage.listComponentTimings('blue-cascadia');
```

Render status with text, display the relevant unit and source, preserve nulls, show unknown rule details even when aggregate has a known warning. Use stable sorting for G11 cards. Plan update takes full input; new values replace old plan. Refresh views after writes; persist owner-scoped plans later in G15. No screen, auth, database or real schedule changes here.
