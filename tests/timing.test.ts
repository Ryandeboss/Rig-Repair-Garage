import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockGarageRepository } from '../src/modules/garage/data/mockGarageRepository.ts';
import { aggregateTiming, evaluatePlan } from '../src/modules/garage/domain/timing.ts';
import type { MaintenancePlanInput, TruckInput } from '../src/modules/garage/domain/types';

const repoForTest = (today = '2026-12-28') => createMockGarageRepository(() => today);
const blue = 'blue-cascadia';
const white = 'white-t680';
const oil = 'blue-engine-oil';
const profile: TruckInput = { name: 'New demo', year: 2020, make: 'Kenworth', model: 'T680', engine: null };
const source = { kind: 'owner', label: 'Fictional owner interval', fictional: true } as const;
const input: MaintenancePlanInput = { componentId: oil, action: 'replace', target: { mode: 'interval', measure: 'miles', amount: 25000 }, dueSoonWithin: 2000, source };

test('seeded mileage interval returns target, elapsed, remaining and source', async () => {
  const repo = repoForTest();
  const timing = await repo.getPlanTiming(blue, 'plan-blue-oil');
  assert.equal(timing.status, 'not-due');
  assert.equal(timing.nextTarget, 823000);
  assert.equal(timing.elapsed, 14430);
  assert.equal(timing.remaining, 10570);
  assert.equal(timing.currentRecordedOn, '2026-12-01');
  assert.equal(timing.baseline?.visitId, 'visit-blue-1');
  assert.equal(timing.plan.source.fictional, true);
});

test('mileage boundaries are inclusive and overdue remaining is negative', async () => {
  const repo = repoForTest();
  for (const [mileage, status, remaining] of [
    [820999, 'not-due', 2001], [821000, 'due-soon', 2000],
    [822999, 'due-soon', 1], [823000, 'due', 0], [823001, 'due', -1],
  ] as const) {
    await repo.addReading(blue, { recordedOn: '2026-12-28', mileage, engineHours: null });
    const timing = await repo.getPlanTiming(blue, 'plan-blue-oil');
    assert.equal(timing.status, status);
    assert.equal(timing.remaining, remaining);
  }
});

test('absolute mileage target does not require a service baseline', async () => {
  const repo = repoForTest();
  const plan = await repo.createPlan(blue, { ...input, action: 'inspect', target: { mode: 'target', measure: 'miles', value: 812430 }, dueSoonWithin: 0 });
  const timing = await repo.getPlanTiming(blue, plan.id);
  assert.equal(timing.status, 'due');
  assert.equal(timing.baseline, null);
  assert.equal(timing.elapsed, null);
  assert.equal(timing.remaining, 0);
});

test('calendar interval handles leap day and month boundaries without mileage', async () => {
  const repo = repoForTest('2026-12-28');
  const truck = await repo.createTruck(profile);
  const component = await repo.createComponent(truck.id, { name: 'Example', category: 'Engine' });
  await repo.createVisit(truck.id, { servicedOn: '2024-02-28', mileage: null, items: [{ componentId: component.id, action: 'inspect' }] }, 'leap');
  const plan = await repo.createPlan(truck.id, { ...input, componentId: component.id, action: 'inspect', target: { mode: 'interval', measure: 'days', amount: 2 }, dueSoonWithin: 0 });
  const timing = await repo.getPlanTiming(truck.id, plan.id);
  assert.equal(timing.nextTarget, '2024-03-01');
  assert.equal(timing.status, 'due');
  assert.equal(timing.unit, 'days');
  assert.equal(timing.currentValue, '2026-12-28');
  assert.equal(timing.baseline?.mileage, null);
});

test('calendar due-soon and exact date boundaries including year change', async () => {
  const repo = repoForTest();
  const plan = await repo.createPlan(blue, { ...input, target: { mode: 'target', measure: 'date', value: '2027-01-01' }, dueSoonWithin: 4 });
  assert.equal((await repo.getPlanTiming(blue, plan.id)).remaining, 4);
  assert.equal((await repo.getPlanTiming(blue, plan.id)).status, 'due-soon');
  const outside = await repo.updatePlan(blue, plan.id, { ...input, target: { mode: 'target', measure: 'date', value: '2027-01-02' }, dueSoonWithin: 4 });
  assert.equal((await repo.getPlanTiming(blue, outside.id)).status, 'not-due');
  await repo.updatePlan(blue, plan.id, { ...input, target: { mode: 'target', measure: 'date', value: '2026-12-28' }, dueSoonWithin: 0 });
  assert.equal((await repo.getPlanTiming(blue, plan.id)).status, 'due');
});

test('calendar arithmetic is independent of daylight saving changes', async () => {
  const repo = repoForTest();
  await repo.createVisit(blue, { servicedOn: '2026-10-31', mileage: null, items: [{ componentId: oil, action: 'inspect' }] }, 'dst');
  const plan = await repo.createPlan(blue, { ...input, action: 'inspect', target: { mode: 'interval', measure: 'days', amount: 2 }, dueSoonWithin: 0 });
  assert.equal((await repo.getPlanTiming(blue, plan.id)).nextTarget, '2026-11-02');
});

test('fractional engine-hour interval and exact floating-point boundary', async () => {
  const repo = repoForTest();
  await repo.createVisit(blue, { servicedOn: '2026-12-02', mileage: null, engineHours: 0.1, items: [{ componentId: oil, action: 'replace' }] }, 'hours');
  const plan = await repo.createPlan(blue, { ...input, target: { mode: 'interval', measure: 'engine-hours', amount: 0.2 }, dueSoonWithin: 0.05 });
  assert.equal((await repo.getPlanTiming(blue, plan.id)).status, 'unknown');
  await repo.addReading(blue, { recordedOn: '2026-12-28', mileage: 820000, engineHours: 0.25 });
  assert.equal((await repo.getPlanTiming(blue, plan.id)).status, 'due-soon');
  await repo.addReading(blue, { recordedOn: '2026-12-28', mileage: 820000, engineHours: 0.3 });
  const timing = await repo.getPlanTiming(blue, plan.id);
  assert.equal(timing.status, 'due');
  assert.equal(timing.remaining, 0);
});

test('missing matching service stays unknown and unrelated action does not reset it', async () => {
  const repo = repoForTest();
  const plan = await repo.createPlan(blue, { ...input, action: 'repair' });
  assert.equal((await repo.getPlanTiming(blue, plan.id)).status, 'unknown');
  await repo.createVisit(blue, { servicedOn: '2026-12-01', mileage: 810000, items: [{ componentId: oil, action: 'inspect' }] }, 'unrelated');
  assert.equal((await repo.getPlanTiming(blue, plan.id)).nextTarget, null);
});

test('latest service with missing mileage never falls back to an older service', async () => {
  const repo = repoForTest();
  await repo.createVisit(blue, { servicedOn: '2026-12-01', mileage: null, items: [{ componentId: oil, action: 'replace' }] }, 'unknown');
  const timing = await repo.getPlanTiming(blue, 'plan-blue-oil');
  assert.equal(timing.status, 'unknown');
  assert.equal(timing.nextTarget, null);
});

test('reading older than service or below baseline yields unknown', async () => {
  const repo = repoForTest();
  await repo.createVisit(blue, { servicedOn: '2026-12-15', mileage: 815000, items: [{ componentId: oil, action: 'replace' }] }, 'new-service');
  assert.match((await repo.getPlanTiming(blue, 'plan-blue-oil')).reason, /predates/);
  await repo.addReading(blue, { recordedOn: '2026-12-28', mileage: 814000, engineHours: null });
  const timing = await repo.getPlanTiming(blue, 'plan-blue-oil');
  assert.equal(timing.status, 'unknown');
  assert.match(timing.reason, /below/);
});

test('maintenance corrections recompute only the matching service baseline', async () => {
  const repo = repoForTest();
  const visit = await repo.createVisit(blue, { servicedOn: '2026-12-01', mileage: 810000, items: [{ componentId: oil, action: 'replace' }] }, 'service');
  assert.equal((await repo.getPlanTiming(blue, 'plan-blue-oil')).nextTarget, 835000);
  await repo.correctVisit(blue, visit.id, { servicedOn: '2026-12-01', mileage: 811000, items: [{ componentId: oil, action: 'replace' }], correctionReason: 'Demo correction' }, 'fix');
  assert.equal((await repo.getPlanTiming(blue, 'plan-blue-oil')).nextTarget, 836000);
  const current = await repo.getTruck(blue);
  assert.equal(current.mileage, 812430);
});

test('absolute targets remain fixed after a matching service', async () => {
  const repo = repoForTest();
  const plan = await repo.updatePlan(blue, 'plan-blue-oil', { ...input, target: { mode: 'target', measure: 'miles', value: 815000 } });
  await repo.createVisit(blue, { servicedOn: '2026-12-01', mileage: 810000, items: [{ componentId: oil, action: 'replace' }] }, 'service');
  assert.equal((await repo.getPlanTiming(blue, plan.id)).nextTarget, 815000);
});

test('aggregate status preserves known warnings and never treats unknown as clear', async () => {
  const repo = repoForTest();
  const unknown = await repo.createPlan(blue, { ...input, target: { mode: 'interval', measure: 'engine-hours', amount: 500 } });
  const getOil = async () => (await repo.listComponentTimings(blue)).find(c => c.component.id === oil);
  assert.equal((await getOil())?.status, 'unknown');
  assert.equal((await getOil())?.hasUnknownRules, true);
  assert.equal((await repo.getPlanTiming(blue, unknown.id)).status, 'unknown');
  await repo.addReading(blue, { recordedOn: '2026-12-28', mileage: 821000, engineHours: null });
  assert.equal((await getOil())?.status, 'due-soon');
  await repo.addReading(blue, { recordedOn: '2026-12-28', mileage: 823000, engineHours: null });
  assert.equal((await getOil())?.status, 'due');
  assert.equal((await getOil())?.hasUnknownRules, true);
  assert.equal((await repo.listComponentTimings(white))[0].status, 'unknown');
  assert.equal(aggregateTiming([]), 'unknown');
  assert.equal(aggregateTiming(['not-due', 'not-due']), 'not-due');
});

test('invalid plan input rejects without changing stored plans', async () => {
  const repo = repoForTest();
  const before = await repo.listPlans(blue);
  const invalid: MaintenancePlanInput[] = [
    { ...input, action: ' ' },
    { ...input, dueSoonWithin: -1 },
    { ...input, dueSoonWithin: 1.5 },
    { ...input, source: { ...source, label: ' ' } },
    { ...input, source: { ...source, fictional: false } },
    { ...input, target: { mode: 'interval', measure: 'days', amount: 0 } },
    { ...input, target: { mode: 'interval', measure: 'miles', amount: Infinity } },
    { ...input, target: { mode: 'interval', measure: 'days', amount: 1.5 } },
    { ...input, target: { mode: 'target', measure: 'date', value: '2026-02-30' } },
    { ...input, target: { mode: 'target', measure: 'engine-hours', value: -1 } },
  ];
  for (const plan of invalid) await assert.rejects(repo.updatePlan(blue, 'plan-blue-oil', plan));
  assert.deepEqual(await repo.listPlans(blue), before);
});

test('duplicate unit, unknown plan and foreign component writes reject', async () => {
  const repo = repoForTest();
  await assert.rejects(repo.createPlan(blue, { ...input, action: ' REPLACE ' }), /already exists/);
  await assert.rejects(repo.createPlan(blue, { ...input, componentId: 'white-engine-oil' }), /Component not found/);
  await assert.rejects(repo.getPlanTiming(white, 'plan-blue-oil'), /not found/);
  await assert.rejects(repo.updatePlan(white, 'plan-blue-oil', input), /not found/);
  await assert.rejects(repo.listComponentTimings('missing'), /Truck not found/);
  const days = await repo.createPlan(blue, { ...input, target: { mode: 'interval', measure: 'days', amount: 90 } });
  await assert.rejects(repo.createPlan(blue, { ...input, target: { mode: 'target', measure: 'date', value: '2027-01-01' } }), /already exists/);
  assert.equal((await repo.listPlans(blue)).length, 2);
  assert.equal((await repo.getPlanTiming(blue, days.id)).unit, 'days');
});

test('overflow and missing readings produce unknown, not invented values', async () => {
  const repo = repoForTest();
  const truck = await repo.createTruck(profile);
  const component = await repo.createComponent(truck.id, { name: 'Demo', category: 'Engine' });
  const plan = await repo.createPlan(truck.id, { ...input, componentId: component.id, target: { mode: 'target', measure: 'miles', value: 0 } });
  assert.equal((await repo.getPlanTiming(truck.id, plan.id)).status, 'unknown');
  await repo.updatePlan(blue, 'plan-blue-oil', { ...input, target: { mode: 'interval', measure: 'miles', amount: Number.MAX_SAFE_INTEGER } });
  assert.equal((await repo.getPlanTiming(blue, 'plan-blue-oil')).nextTarget, null);
  const huge = await repo.createPlan(blue, { ...input, target: { mode: 'interval', measure: 'days', amount: Number.MAX_SAFE_INTEGER } });
  assert.equal((await repo.getPlanTiming(blue, huge.id)).status, 'unknown');
});

test('pure evaluator rejects mismatched truck or service baseline', async () => {
  const repo = repoForTest();
  const plan = (await repo.listPlans(blue))[0];
  const truck = await repo.getTruck(blue);
  const foreign = await repo.getTruck(white);
  assert.throws(() => evaluatePlan(plan, foreign, null, '2026-12-28'), /does not belong/);
  const baseline = await repo.getServiceBaseline(white, 'white-engine-oil', 'replace');
  assert.throws(() => evaluatePlan(plan, truck, baseline, '2026-12-28'), /does not match/);
});
