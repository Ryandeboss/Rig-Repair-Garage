import type { Component, ServiceBaseline, ServiceItemInput, ServiceVisit, ServiceVisitInput } from './types';
import { requiredText, validateDate } from './validation.ts';

export function normalizeAction(action: string): string {
  return requiredText(action, 'Service action').toLowerCase().replace(/\s+/g, ' ');
}

function optionalText(value: string | undefined, label: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new Error(label + ' must be text');
  return value.trim() || undefined;
}

export function validateVisit(input: ServiceVisitInput, truckId: string, components: readonly Component[], today: string): ServiceVisitInput {
  const servicedOn = validateDate(input.servicedOn);
  if (servicedOn > validateDate(today)) throw new Error('Service date cannot be in the future');
  if (input.mileage !== null && (!Number.isSafeInteger(input.mileage) || input.mileage < 0)) {
    throw new Error('Service mileage must be a nonnegative whole number or null');
  }
  const hours = input.engineHours ?? null;
  if (hours !== null && (typeof hours !== 'number' || !Number.isFinite(hours) || hours < 0 || hours > Number.MAX_SAFE_INTEGER)) {
    throw new Error('Service engine hours must be nonnegative and finite or null');
  }
  if (input.costCents !== undefined && (!Number.isSafeInteger(input.costCents) || input.costCents < 0)) {
    throw new Error('Cost must be nonnegative whole cents');
  }
  if (!Array.isArray(input.items) || input.items.length === 0) throw new Error('At least one service item is required');
  const seen = new Set<string>();
  const items = input.items.map((item: ServiceItemInput): ServiceItemInput => {
    if (!item || !components.some(c => c.id === item.componentId && c.truckId === truckId)) {
      throw new Error('Component not found on this truck');
    }
    const action = normalizeAction(item.action);
    const key = JSON.stringify([item.componentId, action]);
    if (seen.has(key)) throw new Error('Duplicate component and service action in this visit');
    seen.add(key);
    return {
      componentId: item.componentId, action,
      partBrand: optionalText(item.partBrand, 'Part brand'),
      partNumber: optionalText(item.partNumber, 'Part number'),
      notes: optionalText(item.notes, 'Item notes'),
    };
  });
  return {
    servicedOn, mileage: input.mileage, engineHours: hours,
    shop: optionalText(input.shop, 'Shop'), costCents: input.costCents,
    notes: optionalText(input.notes, 'Visit notes'), items,
  };
}

// Same-date ties retain acceptance order; a replacement is a new audit event.
export function sortVisits(visits: readonly ServiceVisit[]): ServiceVisit[] {
  return [...visits].sort((a, b) => a.servicedOn.localeCompare(b.servicedOn));
}

export function activeVisits(visits: readonly ServiceVisit[]): ServiceVisit[] {
  const superseded = new Set(visits.map(v => v.correctsVisitId).filter(id => id !== undefined));
  return sortVisits(visits.filter(v => !superseded.has(v.id)));
}

export function latestServiceBaseline(visits: readonly ServiceVisit[], truckId: string, componentId: string, action: string): ServiceBaseline | null {
  const normalizedAction = normalizeAction(action);
  const scoped = visits.filter(v => v.truckId === truckId);
  for (const visit of activeVisits(scoped).reverse()) {
    const item = visit.items.find(i => i.componentId === componentId && normalizeAction(i.action) === normalizedAction);
    if (item) return {
      visitId: visit.id, itemId: item.id, truckId, componentId, action: normalizedAction,
      servicedOn: visit.servicedOn, mileage: visit.mileage, engineHours: visit.engineHours ?? null,
    };
  }
  return null;
}
