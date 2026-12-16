import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mockGarageRepository } from '../src/modules/garage/data/mockGarageRepository.ts';

test('returns the two fictional trucks with distinct IDs and accurate mileage', async () => {
  const trucks = await mockGarageRepository.listTrucks();
  assert.equal(trucks.length, 2);
  assert.equal(new Set(trucks.map((truck) => truck.id)).size, 2);
  assert.deepEqual(
    trucks.map(({ id, engine, mileage }) => ({ id, engine, mileage })),
    [
      { id: 'blue-cascadia', engine: 'Detroit DD15', mileage: 812430 },
      { id: 'white-t680', engine: 'PACCAR MX-13', mileage: 650000 },
    ],
  );
});

test('returns independent snapshots rather than shared fixture objects', async () => {
  const first = await mockGarageRepository.listTrucks();
  const second = await mockGarageRepository.listTrucks();
  assert.notEqual(first, second);
  assert.notEqual(first[0], second[0]);
  assert.deepEqual(first, second);
});
