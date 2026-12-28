import type { Component, MaintenancePlan, MileageReading, Recommendation, RecommendationInput, ServiceVisit, Truck, TruckInput } from '../domain/types';

// Mock and future API implementations share this asynchronous boundary.
// G05/G07/G10 own reading, visit and plan write rules respectively.
export interface GarageRepository {
  listTrucks(): Promise<readonly Truck[]>;
  getTruck(truckId: string): Promise<Truck>;
  createTruck(input: TruckInput): Promise<Truck>;
  updateTruck(truckId: string, input: TruckInput): Promise<Truck>;
  listReadings(truckId: string): Promise<readonly MileageReading[]>;
  listComponents(truckId: string): Promise<readonly Component[]>;
  listVisits(truckId: string): Promise<readonly ServiceVisit[]>;
  listPlans(truckId: string): Promise<readonly MaintenancePlan[]>;
  listRecommendations(truckId: string): Promise<readonly Recommendation[]>;
  createRecommendation(truckId: string, input: RecommendationInput): Promise<Recommendation>;
}
