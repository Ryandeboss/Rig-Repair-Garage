import { demoTrucks } from '../fixtures/demoTrucks.ts';
import { demoComponents, demoPlans, demoReadings, demoRecommendations, demoVisits } from '../fixtures/demoRecords.ts';
import { requiredText, validateDate, validateDemoSource, validateTruck } from '../domain/validation.ts';
import { activeReadings, latestReading, localToday, projectMileage, sortReadings, validateMileageInput, validateReadingSequence } from '../domain/mileage.ts';
import { activeVisits, latestServiceBaseline, sortVisits, validateVisit } from '../domain/maintenance.ts';
import { aggregateTiming, evaluatePlan, timingUnit, validatePlan } from '../domain/timing.ts';
import type { Component, MaintenancePlan, MaintenancePlanInput, MileageReading, MileageSaveResult, Recommendation, ServiceVisit, ServiceVisitInput, Truck } from '../domain/types';
import type { GarageRepository } from './garageRepository';

// Factory gives each test independent state. The browser singleton survives
// navigation but is intentionally reset by a page reload.
export function createMockGarageRepository(today: () => string = localToday): GarageRepository {
  const trucks: Truck[] = structuredClone([...demoTrucks]);
  const readings: MileageReading[] = structuredClone([...demoReadings]);
  const components: Component[] = structuredClone([...demoComponents]);
  const plans: MaintenancePlan[] = structuredClone([...demoPlans]);
  const visits: ServiceVisit[] = structuredClone([...demoVisits]);
  const visitRequests = new Map<string, { fingerprint: string; visit: ServiceVisit }>();
  const recommendations: Recommendation[] = structuredClone([...demoRecommendations]);
  let nextTruck = 1;
  let nextRecommendation = 1;
  let nextReading = 1;
  let nextComponent = 1;
  let nextVisit = 1;
  let nextPlan = 1;

  function findTruck(id: string): Truck {
    const truck = trucks.find((candidate) => candidate.id === id);
    if (!truck) throw new Error('Truck not found');
    return truck;
  }

  function forTruck<T extends { readonly truckId: string }>(id: string, records: readonly T[]): readonly T[] {
    findTruck(id);
    return structuredClone(records.filter((record) => record.truckId === id));
  }

  function truckReadings(id: string): MileageReading[] {
    findTruck(id);
    return readings.filter(record => record.truckId === id);
  }

  function projectedTruck(id: string): Truck {
    return projectMileage(findTruck(id), truckReadings(id));
  }

  function saveReading(reading: MileageReading): MileageSaveResult {
    readings.push(reading);
    nextReading++;
    return structuredClone({ reading, truck: projectedTruck(reading.truckId) });
  }

  function truckVisits(id: string): ServiceVisit[] {
    findTruck(id);
    return visits.filter(v => v.truckId === id);
  }

  function requireComponent(truckId: string, componentId: string): void {
    findTruck(truckId);
    if (!components.some(c => c.id === componentId && c.truckId === truckId)) {
      throw new Error('Component not found on this truck');
    }
  }

  function saveVisit(id: string, input: ServiceVisitInput, requestId: string, correction?: { visitId: string; reason: string }): ServiceVisit {
    const history = truckVisits(id);
    const validated = validateVisit(input, id, components, today());
    const key = JSON.stringify([id, requiredText(requestId, 'Request ID')]);
    const fingerprint = JSON.stringify({ input: validated, correction });
    const prior = visitRequests.get(key);
    if (prior) {
      if (prior.fingerprint !== fingerprint) throw new Error('Request ID already used for different maintenance data');
      return structuredClone(prior.visit);
    }
    if (correction && !activeVisits(history).some(v => v.id === correction.visitId)) {
      throw new Error('Active service visit not found on this truck');
    }

    // All fields and rows have passed validation before any state changes.
    const visitId = 'mock-visit-' + nextVisit;
    const visit: ServiceVisit = {
      ...validated, id: visitId, truckId: id,
      items: validated.items.map((item, index) => ({ ...item, id: visitId + '-item-' + (index + 1) })),
      ...(correction ? { correctsVisitId: correction.visitId, correctionReason: correction.reason } : {}),
    };
    visits.push(visit);
    nextVisit++;
    visitRequests.set(key, { fingerprint, visit });
    return structuredClone(visit);
  }

  function findPlan(id: string, planId: string): MaintenancePlan {
    findTruck(id);
    const plan = plans.find(p => p.id === planId && p.truckId === id);
    if (!plan) throw new Error('Maintenance plan not found on this truck');
    return plan;
  }

  function checkedPlan(id: string, input: MaintenancePlanInput, exceptId?: string): MaintenancePlanInput {
    requireComponent(id, input.componentId);
    const validated = validatePlan(input);
    if (plans.some(p => p.truckId === id && p.id !== exceptId &&
        p.componentId === validated.componentId && p.action === validated.action &&
        timingUnit(p.target) === timingUnit(validated.target))) {
      throw new Error('A plan already exists for this component, action and unit');
    }
    return validated;
  }

  function planTiming(plan: MaintenancePlan) {
    const baseline = latestServiceBaseline(truckVisits(plan.truckId), plan.truckId, plan.componentId, plan.action);
    return evaluatePlan(plan, projectedTruck(plan.truckId), baseline, today());
  }

  return {
    async listTrucks() { return structuredClone(trucks.map(t => projectedTruck(t.id))); },
    async getTruck(id) { return structuredClone(projectedTruck(id)); },
    async createTruck(input) {
      const profile = validateTruck(input);
      const truck: Truck = { ...profile, id: 'mock-truck-' + nextTruck++, mileage: null };
      trucks.push(truck);
      return structuredClone(projectedTruck(truck.id));
    },
    async updateTruck(id, input) {
      const current = findTruck(id);
      const updated: Truck = { ...validateTruck(input), id: current.id, mileage: current.mileage };
      trucks[trucks.indexOf(current)] = updated;
      return structuredClone(projectedTruck(id));
    },
    async listReadings(id) { return structuredClone(sortReadings(truckReadings(id))); },
    async getLatestReading(id) { return structuredClone(latestReading(truckReadings(id))); },
    async addReading(id, input) {
      const history = truckReadings(id);
      const validated = validateMileageInput(input, today());
      validateReadingSequence(validated, history);
      return saveReading({ ...validated, id: 'mock-reading-' + nextReading, truckId: id });
    },
    async correctReading(id, readingId, input) {
      const history = truckReadings(id);
      if (!activeReadings(history).some(r => r.id === readingId)) {
        throw new Error('Active reading not found on this truck');
      }
      const validated = validateMileageInput(input, today());
      const reason = requiredText(input.correctionReason, 'Correction reason');
      // Explicit corrections can lower values. Preserve the previous record
      // rather than silently changing it; subsequent ordinary entries still
      // check their neighbors. The UI must ask for confirmation (G06).
      return saveReading({
        ...validated, id: 'mock-reading-' + nextReading, truckId: id,
        correctsReadingId: readingId, correctionReason: reason,
      });
    },
    async listComponents(id) { return forTruck(id, components); },
    async createComponent(id, input) {
      findTruck(id);
      const name = requiredText(input.name, 'Component name');
      const category = requiredText(input.category, 'Component category');
      const component: Component = { id: 'mock-component-' + nextComponent++, truckId: id, name, category };
      components.push(component);
      return structuredClone(component);
    },
    async listVisits(id) { return structuredClone(sortVisits(truckVisits(id))); },
    async listActiveVisits(id) { return structuredClone(activeVisits(truckVisits(id))); },
    async getVisit(id, visitId) {
      const visit = truckVisits(id).find(v => v.id === visitId);
      if (!visit) throw new Error('Service visit not found on this truck');
      return structuredClone(visit);
    },
    async createVisit(id, input, requestId) { return saveVisit(id, input, requestId); },
    async correctVisit(id, visitId, input, requestId) {
      return saveVisit(id, input, requestId, { visitId, reason: requiredText(input.correctionReason, 'Correction reason') });
    },
    async getServiceBaseline(id, componentId, action) {
      requireComponent(id, componentId);
      return structuredClone(latestServiceBaseline(truckVisits(id), id, componentId, action));
    },
    async listPlans(id) { return forTruck(id, plans); },
    async createPlan(id, input) {
      const validated = checkedPlan(id, input);
      const plan: MaintenancePlan = { ...validated, id: 'mock-plan-' + nextPlan++, truckId: id };
      plans.push(plan);
      return structuredClone(plan);
    },
    async updatePlan(id, planId, input) {
      const prior = findPlan(id, planId);
      const validated = checkedPlan(id, input, prior.id);
      const plan: MaintenancePlan = { ...validated, id: prior.id, truckId: id };
      plans[plans.indexOf(prior)] = plan;
      return structuredClone(plan);
    },
    async getPlanTiming(id, planId) { return structuredClone(planTiming(findPlan(id, planId))); },
    async listComponentTimings(id) {
      findTruck(id);
      return structuredClone(components.filter(c => c.truckId === id).map(component => {
        const rules = plans.filter(p => p.truckId === id && p.componentId === component.id).map(planTiming);
        return { component, rules, status: aggregateTiming(rules.map(r => r.status)),
          hasUnknownRules: rules.length === 0 || rules.some(r => r.status === 'unknown') };
      }));
    },
    async listRecommendations(id) { return forTruck(id, recommendations); },
    async createRecommendation(id, input) {
      findTruck(id);
      if (input.componentId !== null && !components.some((c) => c.id === input.componentId && c.truckId === id)) {
        throw new Error('Component not found on this truck');
      }
      if (!['routine', 'attention', 'high'].includes(input.priority)) throw new Error('Invalid priority');
      const recommendation: Recommendation = {
        id: 'mock-recommendation-' + nextRecommendation,
        truckId: id,
        componentId: input.componentId,
        text: requiredText(input.text, 'Recommendation'),
        recordedOn: validateDate(input.recordedOn),
        author: requiredText(input.author, 'Author'),
        priority: input.priority,
        source: validateDemoSource(input.source),
      };
      nextRecommendation++;
      recommendations.push(recommendation);
      return structuredClone(recommendation);
    },
  };
}

export const mockGarageRepository = createMockGarageRepository();
