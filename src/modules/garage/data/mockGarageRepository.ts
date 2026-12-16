import { demoTrucks } from '../fixtures/demoTrucks';
import type { GarageRepository } from './garageRepository';

export const mockGarageRepository: GarageRepository = {
  async listTrucks() {
    return demoTrucks.map((truck) => ({ ...truck }));
  },
};
