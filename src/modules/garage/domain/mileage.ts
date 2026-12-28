import type { MileageInput, MileageReading, Truck } from './types';
import { validateDate } from './validation.ts';

// A calendar date, not a timestamp. Use the caller's local date in mock mode.
// The persistent API must choose and enforce an authoritative date policy.
export function localToday(): string {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function validateMileageInput(input: MileageInput, today: string): MileageInput {
  const recordedOn = validateDate(input.recordedOn);
  if (recordedOn > validateDate(today)) throw new Error('Reading date cannot be in the future');
  if (!Number.isSafeInteger(input.mileage) || input.mileage < 0) {
    throw new Error('Mileage must be a nonnegative whole number');
  }
  const hours = input.engineHours;
  if (hours !== null && (typeof hours !== 'number' || !Number.isFinite(hours) || hours < 0 || hours > Number.MAX_SAFE_INTEGER)) {
    throw new Error('Engine hours must be a nonnegative finite number or null');
  }
  return { recordedOn, mileage: input.mileage, engineHours: hours };
}

// Keep full audit history; superseded records are omitted from projections.
// Stable sorting preserves accepted insertion order on the same calendar date.
export function sortReadings(readings: readonly MileageReading[]): MileageReading[] {
  return [...readings].sort((a, b) => a.recordedOn.localeCompare(b.recordedOn));
}

export function activeReadings(readings: readonly MileageReading[]): MileageReading[] {
  const superseded = new Set(readings.map(r => r.correctsReadingId).filter(id => id !== undefined));
  return sortReadings(readings.filter(r => !superseded.has(r.id)));
}

export function latestReading(readings: readonly MileageReading[]): MileageReading | null {
  return activeReadings(readings).at(-1) ?? null;
}

// A normal reading must fit its chronological neighbors. A same-day
// addition comes after existing active readings for that day.
export function validateReadingSequence(input: MileageInput, history: readonly MileageReading[]): void {
  const active = activeReadings(history);
  const previous = active.filter(r => r.recordedOn <= input.recordedOn);
  const following = active.filter(r => r.recordedOn > input.recordedOn);
  const before = previous.at(-1);
  const after = following[0];
  if ((before && input.mileage < before.mileage) || (after && input.mileage > after.mileage)) {
    throw new Error('Mileage conflicts with surrounding readings; correct an existing reading with a reason if it is wrong');
  }
  if (input.engineHours !== null) {
    const beforeHours = [...previous].reverse().find(r => r.engineHours !== null)?.engineHours;
    const afterHours = following.find(r => r.engineHours !== null)?.engineHours;
    if ((beforeHours != null && input.engineHours < beforeHours) || (afterHours != null && input.engineHours > afterHours)) {
      throw new Error('Engine hours conflict with surrounding readings; correct an existing reading with a reason if it is wrong');
    }
  }
}

export function projectMileage(truck: Truck, history: readonly MileageReading[]): Truck {
  const latest = latestReading(history);
  return { ...truck, mileage: latest?.mileage ?? null, mileageRecordedOn: latest?.recordedOn ?? null, engineHours: latest?.engineHours ?? null };
}
