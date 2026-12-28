import type { Component, ComponentInput, ComponentTiming, MaintenancePlan, MaintenancePlanInput, MileageCorrectionInput, MileageInput, MileageReading, MileageSaveResult, PlanTiming, Recommendation, RecommendationInput, ServiceBaseline, ServiceVisit, ServiceVisitInput, ServiceVisitCorrectionInput, Truck, TruckInput } from '../domain/types';

// Mock and future API implementations share this asynchronous boundary.
// G05/G07/G10 implement mock reading, visit and plan rules.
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
  createComponent(truckId: string, input: ComponentInput): Promise<Component>;
  listVisits(truckId: string): Promise<readonly ServiceVisit[]>;
  listActiveVisits(truckId: string): Promise<readonly ServiceVisit[]>;
  getVisit(truckId: string, visitId: string): Promise<ServiceVisit>;
  createVisit(truckId: string, input: ServiceVisitInput, requestId: string): Promise<ServiceVisit>;
  correctVisit(truckId: string, visitId: string, input: ServiceVisitCorrectionInput, requestId: string): Promise<ServiceVisit>;
  getServiceBaseline(truckId: string, componentId: string, action: string): Promise<ServiceBaseline | null>;
  listPlans(truckId: string): Promise<readonly MaintenancePlan[]>;
  createPlan(truckId: string, input: MaintenancePlanInput): Promise<MaintenancePlan>;
  updatePlan(truckId: string, planId: string, input: MaintenancePlanInput): Promise<MaintenancePlan>;
  getPlanTiming(truckId: string, planId: string): Promise<PlanTiming>;
  listComponentTimings(truckId: string): Promise<readonly ComponentTiming[]>;
  listRecommendations(truckId: string): Promise<readonly Recommendation[]>;
  createRecommendation(truckId: string, input: RecommendationInput): Promise<Recommendation>;
}
