import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockGarageRepository } from '../src/modules/garage/data/mockGarageRepository.ts';
import type { RecommendationInput, TruckInput } from '../src/modules/garage/domain/types';

const profile: TruckInput = { name: 'Demo truck', year: 2020, make: 'Kenworth', model: 'T680', engine: null };
const recommendation: RecommendationInput = {
  componentId: 'blue-fuel-filter', text: 'Fictional example only', recordedOn: '2026-12-01',
  author: 'Demo expert', priority: 'routine', source: { kind: 'expert', label: 'Fictional example', fictional: true },
};

test('returns the two fictional trucks with distinct IDs and accurate mileage', async () => {
  const repo = createMockGarageRepository();
  const trucks = await repo.listTrucks();
  assert.equal(trucks.length, 2);
  assert.equal(new Set(trucks.map((truck) => truck.id)).size, 2);
  assert.deepEqual(trucks.map(({ id, engine, mileage }) => ({ id, engine, mileage })), [
    { id: 'blue-cascadia', engine: 'Detroit DD15', mileage: 812430 },
    { id: 'white-t680', engine: 'PACCAR MX-13', mileage: 650000 },
  ]);
});

test('returns independent snapshots, including nested service items', async () => {
  const repo = createMockGarageRepository();
  const first = await repo.listTrucks();
  const second = await repo.listTrucks();
  assert.notEqual(first, second);
  assert.notEqual(first[0], second[0]);
  assert.deepEqual(first, second);
  const visitsA = await repo.listVisits('blue-cascadia');
  const visitsB = await repo.listVisits('blue-cascadia');
  assert.notEqual(visitsA[0].items, visitsB[0].items);
  assert.notEqual(visitsA[0].items[0], visitsB[0].items[0]);
  assert.deepEqual(visitsA, visitsB);
});

test('creates and retrieves a truck with empty history and unique ID', async () => {
  const repo = createMockGarageRepository();
  const a = await repo.createTruck(profile);
  const b = await repo.createTruck(profile);
  assert.notEqual(a.id, b.id);
  assert.equal(a.mileage, null);
  assert.deepEqual(await repo.getTruck(a.id), a);
  assert.equal((await repo.listTrucks()).length, 4);
  for (const records of await Promise.all([
    repo.listReadings(a.id), repo.listComponents(a.id), repo.listVisits(a.id),
    repo.listPlans(a.id), repo.listRecommendations(a.id),
  ])) assert.deepEqual(records, []);
});

test('profile updates preserve ID, mileage and other trucks', async () => {
  const repo = createMockGarageRepository();
  const before = await repo.getTruck('blue-cascadia');
  const other = await repo.getTruck('white-t680');
  const updated = await repo.updateTruck(before.id, { ...profile, name: '  Updated demo  ' });
  assert.equal(updated.id, before.id);
  assert.equal(updated.mileage, before.mileage);
  assert.equal(updated.name, 'Updated demo');
  assert.deepEqual(await repo.getTruck(before.id), updated);
  assert.deepEqual(await repo.getTruck(other.id), other);
});

test('invalid profiles reject without changing state', async () => {
  const repo = createMockGarageRepository();
  const before = await repo.listTrucks();
  await assert.rejects(repo.createTruck({ ...profile, name: ' ' }), /required/);
  await assert.rejects(repo.createTruck({ ...profile, year: 2020.5 }), /model year/);
  await assert.rejects(repo.updateTruck('blue-cascadia', { ...profile, make: '' }), /required/);
  assert.deepEqual(await repo.listTrucks(), before);
});

test('all scoped reads and updates reject unknown truck IDs', async () => {
  const repo = createMockGarageRepository();
  for (const read of [
    repo.getTruck, repo.listReadings, repo.listComponents, repo.listVisits,
    repo.listPlans, repo.listRecommendations,
  ]) await assert.rejects(read('missing'), /Truck not found/);
  await assert.rejects(repo.updateTruck('missing', profile), /Truck not found/);
  await assert.rejects(repo.createRecommendation('missing', recommendation), /Truck not found/);
});

test('seeded records stay truck-scoped and component links are consistent', async () => {
  const repo = createMockGarageRepository();
  for (const truck of await repo.listTrucks()) {
    const [readings, components, visits, plans, recommendations] = await Promise.all([
      repo.listReadings(truck.id), repo.listComponents(truck.id), repo.listVisits(truck.id),
      repo.listPlans(truck.id), repo.listRecommendations(truck.id),
    ]);
    const componentIds = new Set(components.map(c => c.id));
    for (const record of [...readings, ...components, ...visits, ...plans, ...recommendations]) {
      assert.equal(record.truckId, truck.id);
    }
    for (const visit of visits) for (const item of visit.items) assert.ok(componentIds.has(item.componentId));
    for (const plan of plans) {
      assert.ok(componentIds.has(plan.componentId));
      assert.equal(plan.source.fictional, true);
    }
    for (const rec of recommendations) {
      assert.ok(rec.componentId === null || componentIds.has(rec.componentId));
      assert.equal(rec.source.fictional, true);
    }
    assert.equal(readings.at(-1)?.mileage, truck.mileage);
  }
});

test('recommendation creation requires a fictional source and a matching component', async () => {
  const repo = createMockGarageRepository();
  const before = await repo.listRecommendations('blue-cascadia');
  await assert.rejects(repo.createRecommendation('blue-cascadia', { ...recommendation, source: { ...recommendation.source, label: ' ' } }), /Source label/);
  await assert.rejects(repo.createRecommendation('blue-cascadia', { ...recommendation, source: { ...recommendation.source, fictional: false } }), /fictional/);
  await assert.rejects(repo.createRecommendation('blue-cascadia', { ...recommendation, componentId: 'white-engine-oil' }), /Component not found/);
  await assert.rejects(repo.createRecommendation('blue-cascadia', { ...recommendation, recordedOn: '2026-02-30' }), /Invalid calendar date/);
  assert.deepEqual(await repo.listRecommendations('blue-cascadia'), before);
  const created = await repo.createRecommendation('blue-cascadia', recommendation);
  assert.equal(created.truckId, 'blue-cascadia');
  assert.equal(created.source.fictional, true);
  assert.deepEqual(await repo.listRecommendations('blue-cascadia'), [...before, created]);
  assert.deepEqual(await repo.listRecommendations('white-t680'), []);
});

test('fresh repository instances reset all mock mutations', async () => {
  const repo = createMockGarageRepository();
  await repo.createTruck(profile);
  await repo.createRecommendation('blue-cascadia', recommendation);
  const fresh = createMockGarageRepository();
  assert.equal((await fresh.listTrucks()).length, 2);
  assert.equal((await fresh.listRecommendations('blue-cascadia')).length, 1);
});
