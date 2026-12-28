import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockGarageRepository } from '../src/modules/garage/data/mockGarageRepository.ts';
import { activeReadings, latestReading } from '../src/modules/garage/domain/mileage.ts';
import type { MileageInput, TruckInput } from '../src/modules/garage/domain/types';

const repoForTest = () => createMockGarageRepository(() => '2026-12-28');
const profile: TruckInput = { name: 'New demo', year: 2020, make: 'Kenworth', model: 'T680', engine: null };
const blue = 'blue-cascadia';
const white = 'white-t680';
const reading = (recordedOn: string, mileage: number, engineHours: number | null = null): MileageInput => ({ recordedOn, mileage, engineHours });

test('seeded projection contains the actual latest reading date and mileage', async () => {
  const repo = repoForTest();
  assert.equal((await repo.getTruck(blue)).mileage, 812430);
  assert.equal((await repo.getTruck(blue)).mileageRecordedOn, '2026-12-01');
  assert.equal((await repo.getLatestReading(blue))?.id, 'reading-blue-2');
  const newTruck = await repo.createTruck(profile);
  assert.equal(newTruck.mileage, null);
  assert.equal(newTruck.mileageRecordedOn, null);
  assert.equal(newTruck.engineHours, null);
  assert.equal(await repo.getLatestReading(newTruck.id), null);
});

test('zero mileage and zero hours are valid for a first reading', async () => {
  const repo = repoForTest();
  const truck = await repo.createTruck(profile);
  const saved = await repo.addReading(truck.id, reading('2026-12-28', 0, 0));
  assert.equal(saved.truck.mileage, 0);
  assert.equal(saved.truck.engineHours, 0);
  assert.equal(saved.truck.mileageRecordedOn, '2026-12-28');
  assert.deepEqual(await repo.getTruck(truck.id), saved.truck);
});

test('rejects negative, fractional, nonfinite and unsafe mileage', async () => {
  const repo = repoForTest();
  const truck = await repo.createTruck(profile);
  for (const n of [-1, 1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(repo.addReading(truck.id, reading('2026-12-28', n)), /nonnegative whole number/);
  }
  assert.deepEqual(await repo.listReadings(truck.id), []);
  assert.equal((await repo.getTruck(truck.id)).mileage, null);
});

test('rejects invalid engine hours but accepts fractional hours and unknown hours', async () => {
  const repo = repoForTest();
  const truck = await repo.createTruck(profile);
  for (const n of [-1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(repo.addReading(truck.id, reading('2026-12-27', 100, n)), /Engine hours/);
  }
  const saved = await repo.addReading(truck.id, reading('2026-12-27', 100, 1.5));
  assert.equal(saved.truck.engineHours, 1.5);
  assert.equal((await repo.addReading(truck.id, reading('2026-12-28', 120))).truck.engineHours, null);
});

test('validates exact calendar dates and rejects future dates', async () => {
  const repo = repoForTest();
  const truck = await repo.createTruck(profile);
  for (const date of ['2026-2-01', '2026-02-29', '2026-04-31', 'not a date']) {
    await assert.rejects(repo.addReading(truck.id, reading(date, 10)), /date/i);
  }
  await assert.rejects(repo.addReading(truck.id, reading('2026-12-29', 10)), /future/);
  await repo.addReading(truck.id, reading('2024-02-29', 10));
  assert.equal((await repo.addReading(truck.id, reading('2026-12-28', 20))).truck.mileage, 20);
});

test('backdated reading fits history but does not replace newer mileage', async () => {
  const repo = repoForTest();
  const saved = await repo.addReading(blue, reading('2026-11-01', 805000));
  assert.equal(saved.truck.mileage, 812430);
  assert.equal(saved.truck.mileageRecordedOn, '2026-12-01');
  assert.equal((await repo.getLatestReading(blue))?.id, 'reading-blue-2');
  assert.deepEqual((await repo.listReadings(blue)).map(r => r.recordedOn), ['2026-10-01', '2026-11-01', '2026-12-01']);
});

test('same-day ties use acceptance order, not ID sort or greatest mileage', async () => {
  const repo = repoForTest();
  const truck = await repo.createTruck(profile);
  let lastId = '';
  for (let i = 0; i < 12; i++) {
    lastId = (await repo.addReading(truck.id, reading('2026-12-28', 20))).reading.id;
  }
  assert.equal((await repo.getLatestReading(truck.id))?.id, lastId);
  assert.equal(latestReading(await repo.listReadings(truck.id))?.id, lastId);
});

test('ordinary readings cannot contradict chronological neighbors', async () => {
  const repo = repoForTest();
  const before = await repo.listReadings(blue);
  for (const input of [
    reading('2026-12-28', 812429),
    reading('2026-11-01', 797999),
    reading('2026-11-01', 812431),
    reading('2026-12-01', 812429),
  ]) await assert.rejects(repo.addReading(blue, input), /surrounding readings/);
  assert.deepEqual(await repo.listReadings(blue), before);
});

test('known engine hours neighbors are enforced even across unknown hours', async () => {
  const repo = repoForTest();
  const truck = await repo.createTruck(profile);
  await repo.addReading(truck.id, reading('2026-12-01', 100, 10));
  await repo.addReading(truck.id, reading('2026-12-10', 200));
  await repo.addReading(truck.id, reading('2026-12-20', 300, 20));
  await assert.rejects(repo.addReading(truck.id, reading('2026-12-15', 250, 9)), /Engine hours conflict/);
  await assert.rejects(repo.addReading(truck.id, reading('2026-12-15', 250, 21)), /Engine hours conflict/);
  assert.equal((await repo.addReading(truck.id, reading('2026-12-15', 250, 15))).truck.engineHours, 20);
});

test('lower correction is explicit and preserves original audit record', async () => {
  const repo = repoForTest();
  const original = await repo.getLatestReading(blue);
  assert.ok(original);
  const corrected = await repo.correctReading(blue, original.id, {
    ...reading(original.recordedOn, 797000), correctionReason: '  Odometer entry was wrong  ',
  });
  assert.equal(corrected.truck.mileage, 797000);
  assert.equal(corrected.reading.correctsReadingId, original.id);
  assert.equal(corrected.reading.correctionReason, 'Odometer entry was wrong');
  const history = await repo.listReadings(blue);
  assert.deepEqual(history.find(r => r.id === original.id), original);
  assert.equal(history.length, 3);
  assert.ok(!activeReadings(history).some(r => r.id === original.id));
  assert.equal((await repo.getLatestReading(blue))?.id, corrected.reading.id);
  assert.equal((await repo.listTrucks()).find(t => t.id === blue)?.mileage, 797000);
});

test('correction chains keep history and stale correction targets reject', async () => {
  const repo = repoForTest();
  const first = await repo.correctReading(blue, 'reading-blue-2', {
    ...reading('2026-12-01', 810000), correctionReason: 'First correction',
  });
  const second = await repo.correctReading(blue, first.reading.id, {
    ...reading('2026-12-01', 809000), correctionReason: 'Second correction',
  });
  await assert.rejects(repo.correctReading(blue, 'reading-blue-2', {
    ...reading('2026-12-01', 808000), correctionReason: 'Stale',
  }), /Active reading not found/);
  assert.equal((await repo.getLatestReading(blue))?.id, second.reading.id);
  assert.equal((await repo.listReadings(blue)).length, 4);
  assert.equal(activeReadings(await repo.listReadings(blue)).length, 2);
});

test('correction can change date without incorrectly replacing current record', async () => {
  const repo = repoForTest();
  await repo.correctReading(blue, 'reading-blue-2', {
    ...reading('2026-09-01', 790000), correctionReason: 'Wrong month',
  });
  assert.equal((await repo.getTruck(blue)).mileage, 798000);
  assert.equal((await repo.getTruck(blue)).mileageRecordedOn, '2026-10-01');
});

test('invalid, missing and foreign correction targets leave both trucks unchanged', async () => {
  const repo = repoForTest();
  const before = await repo.listTrucks();
  const history = await repo.listReadings(blue);
  const input = { ...reading('2026-12-01', 810000), correctionReason: 'Correction' };
  await assert.rejects(repo.correctReading(blue, 'reading-white-1', input), /Active reading not found/);
  await assert.rejects(repo.correctReading(blue, 'missing', input), /Active reading not found/);
  await assert.rejects(repo.correctReading(blue, 'reading-blue-2', { ...input, correctionReason: ' ' }), /Correction reason/);
  await assert.rejects(repo.correctReading(blue, 'reading-blue-2', { ...input, mileage: -1 }), /nonnegative/);
  await assert.rejects(repo.correctReading(blue, 'reading-blue-2', { ...input, recordedOn: '2026-12-29' }), /future/);
  await assert.rejects(repo.addReading('missing', input), /Truck not found/);
  await assert.rejects(repo.getLatestReading('missing'), /Truck not found/);
  assert.deepEqual(await repo.listReadings(blue), history);
  assert.deepEqual(await repo.listTrucks(), before);
});

test('profile edits and service history do not change current reading projection', async () => {
  const repo = repoForTest();
  await repo.addReading(blue, reading('2026-12-28', 820000));
  const updated = await repo.updateTruck(blue, { ...profile, name: 'Renamed' });
  assert.equal(updated.mileage, 820000);
  assert.equal(updated.mileageRecordedOn, '2026-12-28');
  assert.equal((await repo.listVisits(blue))[0].mileage, 798000);
  assert.equal((await repo.getTruck(blue)).mileage, 820000);
  assert.equal((await repo.getTruck(white)).mileage, 650000);
  assert.equal((await repoForTest().getTruck(blue)).mileage, 812430);
});
