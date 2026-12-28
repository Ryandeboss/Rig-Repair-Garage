import { demoTrucks } from '../fixtures/demoTrucks.ts';
import { demoComponents, demoPlans, demoReadings, demoRecommendations, demoVisits } from '../fixtures/demoRecords.ts';
import { requiredText, validateDate, validateDemoSource, validateTruck } from '../domain/validation.ts';
import type { Recommendation, Truck } from '../domain/types';
import type { GarageRepository } from './garageRepository';

// Factory gives each test independent state. The browser singleton survives
// navigation but is intentionally reset by a page reload.
export function createMockGarageRepository(): GarageRepository {
  const trucks: Truck[] = structuredClone([...demoTrucks]);
  const recommendations: Recommendation[] = structuredClone([...demoRecommendations]);
  let nextTruck = 1;
  let nextRecommendation = 1;

  function findTruck(id: string): Truck {
    const truck = trucks.find((candidate) => candidate.id === id);
    if (!truck) throw new Error('Truck not found');
    return truck;
  }

  function forTruck<T extends { readonly truckId: string }>(id: string, records: readonly T[]): readonly T[] {
    findTruck(id);
    return structuredClone(records.filter((record) => record.truckId === id));
  }

  return {
    async listTrucks() { return structuredClone(trucks); },
    async getTruck(id) { return structuredClone(findTruck(id)); },
    async createTruck(input) {
      const profile = validateTruck(input);
      const truck: Truck = { ...profile, id: 'mock-truck-' + nextTruck++, mileage: null };
      trucks.push(truck);
      return structuredClone(truck);
    },
    async updateTruck(id, input) {
      const current = findTruck(id);
      const updated: Truck = { ...validateTruck(input), id: current.id, mileage: current.mileage };
      trucks[trucks.indexOf(current)] = updated;
      return structuredClone(updated);
    },
    async listReadings(id) { return forTruck(id, demoReadings); },
    async listComponents(id) { return forTruck(id, demoComponents); },
    async listVisits(id) { return forTruck(id, demoVisits); },
    async listPlans(id) { return forTruck(id, demoPlans); },
    async listRecommendations(id) { return forTruck(id, recommendations); },
    async createRecommendation(id, input) {
      findTruck(id);
      if (input.componentId !== null && !demoComponents.some((c) => c.id === input.componentId && c.truckId === id)) {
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
