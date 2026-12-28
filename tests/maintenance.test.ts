import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockGarageRepository } from '../src/modules/garage/data/mockGarageRepository.ts';
import type { ServiceVisitInput, TruckInput } from '../src/modules/garage/domain/types';

const repoForTest = () => createMockGarageRepository(() => '2026-12-28');
const blue = 'blue-cascadia';
const white = 'white-t680';
const oil = 'blue-engine-oil';
const filter = 'blue-fuel-filter';
const profile: TruckInput = { name: 'New demo', year: 2020, make: 'Kenworth', model: 'T680', engine: null };
const input: ServiceVisitInput = {
  servicedOn: '2026-12-15', mileage: 815000, engineHours: 1000.5,
  shop: '  Demo shop  ', costCents: 35000, notes: '  Example invoice  ',
  items: [
    { componentId: oil, action: '  REPLACE  ', partBrand: 'Demo brand', partNumber: '123' },
    { componentId: filter, action: 'replace', notes: 'Demo note' },
  ],
};

test('saves multiple items as one visit and preserves optional details', async () => {
  const repo = repoForTest();
  const visit = await repo.createVisit(blue, input, 'create-1');
  assert.equal(visit.items.length, 2);
  assert.equal(new Set(visit.items.map(i => i.id)).size, 2);
  assert.equal(visit.truckId, blue);
  assert.equal(visit.shop, 'Demo shop');
  assert.equal(visit.costCents, 35000);
  assert.equal(visit.notes, 'Example invoice');
  assert.equal(visit.engineHours, 1000.5);
  assert.equal(visit.items[0].action, 'replace');
  assert.equal(visit.items[0].partNumber, '123');
  assert.equal(visit.items[1].notes, 'Demo note');
  assert.deepEqual(await repo.getVisit(blue, visit.id), visit);
  assert.equal((await repo.listActiveVisits(blue)).length, 2);
  assert.equal((await repo.listVisits(white)).length, 1);
});

test('one invalid item rolls back all rows and does not consume retry key', async () => {
  const repo = repoForTest();
  const before = await repo.listVisits(blue);
  const baseline = await repo.getServiceBaseline(blue, oil, 'replace');
  await assert.rejects(repo.createVisit(blue, {
    ...input, items: [input.items[0], { componentId: 'white-engine-oil', action: 'replace' }],
  }, 'retry'), /Component not found/);
  assert.deepEqual(await repo.listVisits(blue), before);
  assert.deepEqual(await repo.getServiceBaseline(blue, oil, 'replace'), baseline);
  assert.equal((await repo.createVisit(blue, input, 'retry')).items.length, 2);
});

test('rejects empty, blank and duplicate service items', async () => {
  const repo = repoForTest();
  const before = await repo.listVisits(blue);
  for (const items of [
    [], [{ componentId: oil, action: ' ' }],
    [{ componentId: 'missing', action: 'replace' }],
    [{ componentId: oil, action: 'Replace' }, { componentId: oil, action: ' replace ' }],
  ]) await assert.rejects(repo.createVisit(blue, { ...input, items }, 'invalid'));
  assert.deepEqual(await repo.listVisits(blue), before);
});

test('validates dates, historical mileage, hours and whole-cent costs', async () => {
  const repo = repoForTest();
  const before = await repo.listVisits(blue);
  for (const change of [
    { servicedOn: '2026-02-30' }, { servicedOn: '2026-12-29' },
    { mileage: -1 }, { mileage: 1.2 }, { mileage: NaN }, { mileage: Infinity },
    { engineHours: -1 }, { engineHours: Infinity },
    { costCents: -1 }, { costCents: 1.5 }, { costCents: NaN },
    { costCents: Number.MAX_SAFE_INTEGER + 1 },
  ]) await assert.rejects(repo.createVisit(blue, { ...input, ...change }, 'invalid'));
  assert.deepEqual(await repo.listVisits(blue), before);
  const zero = await repo.createVisit(blue, { ...input, mileage: 0, engineHours: 0, costCents: 0 }, 'zero');
  assert.equal(zero.mileage, 0);
  assert.equal(zero.engineHours, 0);
  assert.equal(zero.costCents, 0);
});

test('new truck can register a component and save maintenance without mileage', async () => {
  const repo = repoForTest();
  const truck = await repo.createTruck(profile);
  await assert.rejects(repo.createComponent(truck.id, { name: ' ', category: 'Engine' }), /Component name/);
  const component = await repo.createComponent(truck.id, { name: ' Oil filter ', category: ' Engine ' });
  assert.equal(component.name, 'Oil filter');
  assert.equal(component.truckId, truck.id);
  assert.deepEqual(await repo.listComponents(truck.id), [component]);
  const visit = await repo.createVisit(truck.id, {
    servicedOn: '2026-12-28', mileage: null, items: [{ componentId: component.id, action: 'replace' }],
  }, 'new-truck');
  assert.equal(visit.mileage, null);
  assert.equal(visit.engineHours, null);
  assert.equal((await repo.getTruck(truck.id)).mileage, null);
  assert.equal((await repo.getServiceBaseline(truck.id, component.id, 'replace'))?.visitId, visit.id);
  await assert.rejects(repo.getServiceBaseline(blue, component.id, 'replace'), /Component not found/);
});

test('same request key and normalized payload return same visit without duplicate', async () => {
  const repo = repoForTest();
  const [first, second] = await Promise.all([
    repo.createVisit(blue, input, 'duplicate'),
    repo.createVisit(blue, { ...input, shop: 'Demo shop' }, 'duplicate'),
  ]);
  assert.deepEqual(second, first);
  assert.equal((await repo.listVisits(blue)).length, 2);
  await assert.rejects(repo.createVisit(blue, { ...input, costCents: 1 }, 'duplicate'), /Request ID already used/);
  await assert.rejects(repo.createVisit(blue, input, ' '), /Request ID/);
  const separate = await repo.createVisit(white, {
    ...input, items: [{ componentId: 'white-engine-oil', action: 'replace' }],
  }, 'duplicate');
  assert.equal(separate.truckId, white);
});

test('latest baseline uses date, matching action and component, not insertion or mileage', async () => {
  const repo = repoForTest();
  const latest = await repo.createVisit(blue, { ...input, items: [input.items[0]] }, 'latest');
  await repo.createVisit(blue, {
    ...input, servicedOn: '2026-11-01', mileage: 900000, items: [input.items[0]],
  }, 'backdate');
  const inspected = await repo.createVisit(blue, {
    ...input, servicedOn: '2026-12-20', items: [{ componentId: oil, action: 'Inspect' }],
  }, 'inspect');
  assert.equal((await repo.getServiceBaseline(blue, oil, ' REPLACE '))?.visitId, latest.id);
  assert.equal((await repo.getServiceBaseline(blue, oil, 'inspect'))?.visitId, inspected.id);
  assert.equal((await repo.getServiceBaseline(blue, filter, 'replace'))?.visitId, 'visit-blue-1');
  assert.equal(await repo.getServiceBaseline(blue, oil, 'repair'), null);
});

test('same-date ties are deterministic and unknown latest values stay unknown', async () => {
  const repo = repoForTest();
  await repo.createVisit(blue, input, 'first');
  const last = await repo.createVisit(blue, { ...input, mileage: null, engineHours: null }, 'last');
  const baseline = await repo.getServiceBaseline(blue, oil, 'replace');
  assert.equal(baseline?.visitId, last.id);
  assert.equal(baseline.mileage, null);
  assert.equal(baseline.engineHours, null);
});

test('correction retains original and only changes matching baselines', async () => {
  const repo = repoForTest();
  const other = await repo.getServiceBaseline(white, 'white-engine-oil', 'replace');
  const inspected = await repo.createVisit(blue, {
    ...input, servicedOn: '2026-12-18', items: [{ componentId: oil, action: 'inspect' }],
  }, 'inspect');
  const visit = await repo.createVisit(blue, input, 'original');
  const corrected = await repo.correctVisit(blue, visit.id, {
    ...input, mileage: 814000, items: [input.items[0]], correctionReason: ' Filter was not replaced ',
  }, 'correct');
  assert.equal(corrected.correctsVisitId, visit.id);
  assert.equal(corrected.correctionReason, 'Filter was not replaced');
  assert.deepEqual(await repo.getVisit(blue, visit.id), visit);
  assert.ok(!(await repo.listActiveVisits(blue)).some(v => v.id === visit.id));
  assert.equal((await repo.getServiceBaseline(blue, oil, 'replace'))?.mileage, 814000);
  assert.equal((await repo.getServiceBaseline(blue, filter, 'replace'))?.visitId, 'visit-blue-1');
  assert.equal((await repo.getServiceBaseline(blue, oil, 'inspect'))?.visitId, inspected.id);
  assert.deepEqual(await repo.getServiceBaseline(white, 'white-engine-oil', 'replace'), other);
});

test('correction can be backdated and retains a full chain; retry is idempotent', async () => {
  const repo = repoForTest();
  const visit = await repo.createVisit(blue, input, 'original');
  const correction = { ...input, servicedOn: '2026-09-01', correctionReason: 'Wrong date' };
  const first = await repo.correctVisit(blue, visit.id, correction, 'correction');
  assert.deepEqual(await repo.correctVisit(blue, visit.id, correction, 'correction'), first);
  assert.equal((await repo.getServiceBaseline(blue, oil, 'replace'))?.visitId, 'visit-blue-1');
  const second = await repo.correctVisit(blue, first.id, {
    ...input, correctionReason: 'Date rechecked',
  }, 'second');
  assert.equal((await repo.getServiceBaseline(blue, oil, 'replace'))?.visitId, second.id);
  assert.equal((await repo.listVisits(blue)).length, 4);
  assert.equal((await repo.listActiveVisits(blue)).length, 2);
});

test('invalid corrections preserve history; stale and foreign targets reject', async () => {
  const repo = repoForTest();
  const original = await repo.createVisit(blue, input, 'original');
  const before = await repo.listVisits(blue);
  const valid = { ...input, correctionReason: 'Correct invoice' };
  await assert.rejects(repo.correctVisit(blue, 'visit-white-1', valid, 'foreign'), /Active service visit not found/);
  await assert.rejects(repo.correctVisit(blue, original.id, { ...valid, correctionReason: ' ' }, 'blank'), /Correction reason/);
  await assert.rejects(repo.correctVisit(blue, original.id, { ...valid, items: [] }, 'empty'), /At least one/);
  assert.deepEqual(await repo.listVisits(blue), before);
  await repo.correctVisit(blue, original.id, valid, 'good');
  await assert.rejects(repo.correctVisit(blue, original.id, valid, 'stale'), /Active service visit not found/);
  await assert.rejects(repo.getVisit(white, original.id), /Service visit not found/);
});

test('service saves and corrections never update the odometer or leak across trucks', async () => {
  const repo = repoForTest();
  const before = await repo.listTrucks();
  const visit = await repo.createVisit(blue, { ...input, mileage: 999999 }, 'service');
  await repo.correctVisit(blue, visit.id, { ...input, mileage: 2, correctionReason: 'Wrong odometer' }, 'fix');
  assert.deepEqual(await repo.listTrucks(), before);
  await assert.rejects(repo.createVisit('missing', input, 'missing'), /Truck not found/);
  await assert.rejects(repo.listActiveVisits('missing'), /Truck not found/);
  assert.equal((await repoForTest().listVisits(blue)).length, 1);
});

test('returned visits and nested items are detached snapshots', async () => {
  const repo = repoForTest();
  const saved = await repo.createVisit(blue, input, 'snapshot');
  const read = await repo.getVisit(blue, saved.id);
  assert.deepEqual(read, saved);
  assert.notEqual(read, saved);
  assert.notEqual(read.items, saved.items);
  assert.notEqual(read.items[0], saved.items[0]);
});
