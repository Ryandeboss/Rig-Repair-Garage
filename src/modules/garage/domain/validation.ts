import type { Source, TruckInput } from './types';

export function requiredText(value: string, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(field + ' is required');
  return value.trim();
}

function optionalText(value: string | null | undefined): string | null {
  return value == null ? null : value.trim() || null;
}

export function validateTruck(input: TruckInput): TruckInput {
  if (!Number.isInteger(input.year) || input.year < 1900 || input.year > new Date().getUTCFullYear() + 1) {
    throw new Error('Enter a valid model year');
  }
  return {
    name: requiredText(input.name, 'Truck name'),
    year: input.year,
    make: requiredText(input.make, 'Make'),
    model: requiredText(input.model, 'Model'),
    engine: optionalText(input.engine),
    nickname: optionalText(input.nickname),
    vin: optionalText(input.vin),
    transmission: optionalText(input.transmission),
    photoUrl: optionalText(input.photoUrl),
  };
}

export function validateDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Enter a date in YYYY-MM-DD format');
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error('Invalid calendar date');
  return value;
}

export function validateDemoSource(source: Source): Source {
  if (!source || !['owner', 'manufacturer', 'expert', 'rrc-estimate'].includes(source.kind)) throw new Error('A valid source is required');
  if (source.fictional !== true) throw new Error('Mock sources must be marked fictional');
  return { kind: source.kind, label: requiredText(source.label, 'Source label'), reference: optionalText(source.reference) ?? undefined, fictional: true };
}
