import type { Component, MaintenancePlan, MileageCorrectionInput, MileageInput, MileageReading, MileageSaveResult, Recommendation, RecommendationInput, ServiceVisit, Truck, TruckInput } from '../domain/types';

// Mock and future API implementations share this asynchronous boundary.
// G05 implements reading writes; G07/G10 own visit and plan write rules.
export interface GarageRepository {
  listTrucks(): Promise<readonly Truck[]>;
  getTruck(truckId: string): Promise<Truck>;
  createTruck(input: TruckInput): Promise<Truck>;
  updateTruck(truckId: string, input: TruckInput): Promise<Truck>;
  listReadings(truckId: string): Promise<readonly MileageReading[]>;
  getLatestReading(truckId: string): Promise<MileageReading | null>;
  addReading(truckId: string, input: MileageInput): Promise<MileageSaveResult>;
  correctReading(truckId: string, readingId: string, input: MileageCorrectionInput): Promise<MileageSaveResult>;
  listComponents(truckId: string): Promise<readonly Component[]>;
  listVisits(truckId: string): Promise<readonly ServiceVisit[]>;
  listPlans(truckId: string): Promise<readonly MaintenancePlan[]>;
  listRecommendations(truckId: string): Promise<readonly Recommendation[]>;
  createRecommendation(truckId: string, input: RecommendationInput): Promise<Recommendation>;
}
