import type { Truck } from '../domain/types';

// The mock and future API implementations share this boundary.
export interface GarageRepository {
  listTrucks(): Promise<readonly Truck[]>;
}
