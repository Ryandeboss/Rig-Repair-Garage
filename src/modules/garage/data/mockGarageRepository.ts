import { demoTrucks } from '../fixtures/demoTrucks.ts';
import { demoComponents, demoPlans, demoReadings, demoRecommendations, demoVisits } from '../fixtures/demoRecords.ts';
import { requiredText, validateDate, validateDemoSource, validateTruck } from '../domain/validation.ts';
import { activeReadings, latestReading, localToday, projectMileage, sortReadings, validateMileageInput, validateReadingSequence } from '../domain/mileage.ts';
import type { MileageReading, MileageSaveResult, Recommendation, Truck } from '../domain/types';
import type { GarageRepository } from './garageRepository';

// Factory gives each test independent state. The browser singleton survives
// navigation but is intentionally reset by a page reload.
export function createMockGarageRepository(today: () => string = localToday): GarageRepository {
  const trucks: Truck[] = structuredClone([...demoTrucks]);
  const readings: MileageReading[] = structuredClone([...demoReadings]);
  const recommendations: Recommendation[] = structuredClone([...demoRecommendations]);
  let nextTruck = 1;
  let nextRecommendation = 1;
  let nextReading = 1;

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
