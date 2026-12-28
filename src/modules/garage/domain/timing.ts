import type { MaintenancePlan, MaintenancePlanInput, PlanTiming, ServiceBaseline, TimingStatus, TimingUnit, Truck } from './types';
import { normalizeAction } from './maintenance.ts';
import { validateDate, validateDemoSource } from './validation.ts';

const DAY_MS = 86400000;

export function timingUnit(target: MaintenancePlan['target']): TimingUnit {
  return target.measure === 'date' ? 'days' : target.measure;
}

function validQuantity(value: number, unit: TimingUnit): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 &&
    value <= Number.MAX_SAFE_INTEGER && (unit === 'engine-hours' || Number.isSafeInteger(value));
}

export function validatePlan(input: MaintenancePlanInput): MaintenancePlanInput {
  const action = normalizeAction(input.action);
  const target = input.target;
  if (!target) throw new Error('A service target is required');
  if (target.mode === 'interval') {
    if (!['miles', 'days', 'engine-hours'].includes(target.measure) ||
        !validQuantity(target.amount, target.measure) || target.amount === 0) {
      throw new Error('Interval must be positive and valid for its unit');
    }
  } else if (target.mode === 'target') {
    if (target.measure === 'date') validateDate(target.value);
    else if (!['miles', 'engine-hours'].includes(target.measure) || !validQuantity(target.value, target.measure)) {
      throw new Error('Invalid numeric service target');
    }
  } else throw new Error('Invalid service target mode');
  if (!validQuantity(input.dueSoonWithin, timingUnit(target))) throw new Error('Invalid due-soon window');
  return { componentId: input.componentId, action, target: structuredClone(target),
    dueSoonWithin: input.dueSoonWithin, source: validateDemoSource(input.source) };
}

function dayNumber(date: string): number {
  return Date.parse(validateDate(date) + 'T00:00:00Z') / DAY_MS;
}

function addDays(date: string, days: number): string | null {
  const result = new Date((dayNumber(date) + days) * DAY_MS);
  if (!Number.isFinite(result.getTime())) return null;
  const iso = result.toISOString();
  return /^\d{4}-\d{2}-\d{2}T/.test(iso) ? iso.slice(0, 10) : null;
}

export function aggregateTiming(statuses: readonly TimingStatus[]): TimingStatus {
  if (statuses.includes('due')) return 'due';
  if (statuses.includes('due-soon')) return 'due-soon';
  if (statuses.length === 0 || statuses.includes('unknown')) return 'unknown';
  return 'not-due';
}

// Evaluate exactly one rule. Unknown information never implies not due.
// For intervals, a recorded reading older than the service is not evidence of
// distance/hours since that service. Explicit targets don't require a baseline.
export function evaluatePlan(plan: MaintenancePlan, truck: Truck, baseline: ServiceBaseline | null, today: string): PlanTiming {
  validateDate(today);
  if (plan.truckId !== truck.id) throw new Error('Plan does not belong to this truck');
  if (baseline && (baseline.truckId !== truck.id || baseline.componentId !== plan.componentId ||
      normalizeAction(baseline.action) !== normalizeAction(plan.action))) {
    throw new Error('Service baseline does not match plan');
  }
  const unit = timingUnit(plan.target);
  const currentValue = unit === 'days' ? today : unit === 'miles' ? truck.mileage : truck.engineHours ?? null;
  const currentRecordedOn = unit === 'days' ? today : truck.mileageRecordedOn ?? null;
  const baseValue = unit === 'days' ? baseline?.servicedOn ?? null :
    unit === 'miles' ? baseline?.mileage ?? null : baseline?.engineHours ?? null;
  let nextTarget: number | string | null = null;
  let elapsed: number | null = null;
  let remaining: number | null = null;
  const result = (status: TimingStatus, reason: string): PlanTiming => ({
    plan, baseline, status, unit, nextTarget, currentValue, currentRecordedOn, elapsed, remaining, reason,
  });
  if (plan.target.mode === 'target') nextTarget = plan.target.value;
  else if (baseValue !== null) {
    if (unit === 'days' && typeof baseValue === 'string') nextTarget = addDays(baseValue, plan.target.amount);
    else if (typeof baseValue === 'number' && validQuantity(baseValue, unit)) {
      const sum = baseValue + plan.target.amount;
      if (validQuantity(sum, unit)) nextTarget = sum;
    }
  }
  if (nextTarget === null) return result('unknown', 'Missing matching service baseline or target outside supported range');
  if (currentValue === null || currentRecordedOn === null) return result('unknown', 'Missing current reading');
  if (currentRecordedOn > today) return result('unknown', 'Current reading is dated after evaluation date');
  if (plan.target.mode === 'interval' && baseline && currentRecordedOn < baseline.servicedOn) {
    return result('unknown', 'Current reading predates the matching service');
  }
  if (unit === 'days' && typeof currentValue === 'string' && typeof nextTarget === 'string') {
    remaining = dayNumber(nextTarget) - dayNumber(currentValue);
    if (typeof baseValue === 'string' && dayNumber(currentValue) >= dayNumber(baseValue)) elapsed = dayNumber(currentValue) - dayNumber(baseValue);
  } else if (typeof currentValue === 'number' && typeof nextTarget === 'number' && validQuantity(currentValue, unit)) {
    if (plan.target.mode === 'interval' && typeof baseValue === 'number' && currentValue < baseValue) {
      return result('unknown', 'Current reading is below the matching service baseline');
    }
    remaining = nextTarget - currentValue;
    if (typeof baseValue === 'number' && currentValue >= baseValue && baseline && currentRecordedOn >= baseline.servicedOn) {
      elapsed = currentValue - baseValue;
    }
  } else return result('unknown', 'Incompatible or invalid reading');
  // Tolerate tiny binary rounding error for fractional engine hours only.
  const epsilon = unit === 'engine-hours' ? Math.min(1e-7, 4 * Number.EPSILON * Math.max(1, Math.abs(Number(currentValue)), Math.abs(Number(nextTarget)), plan.dueSoonWithin)) : 0;
  if (Math.abs(remaining) <= epsilon) remaining = 0;
  if (remaining <= 0) return result('due', 'Recorded value has reached or passed the target');
  if (remaining - plan.dueSoonWithin <= epsilon) return result('due-soon', 'Within the configured due-soon window');
  return result('not-due', 'Recorded value is outside the configured due-soon window');
}
