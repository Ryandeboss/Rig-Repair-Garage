import type { Component, MaintenancePlan, MileageReading, Recommendation, ServiceVisit } from '../domain/types';

// Every record here is fictional. No service interval or advice is manufacturer verified.
export const demoReadings: readonly MileageReading[] = [
  { id: 'reading-blue-1', truckId: 'blue-cascadia', recordedOn: '2026-10-01', mileage: 798000, engineHours: null },
  { id: 'reading-blue-2', truckId: 'blue-cascadia', recordedOn: '2026-12-01', mileage: 812430, engineHours: null },
  { id: 'reading-white-1', truckId: 'white-t680', recordedOn: '2026-12-01', mileage: 650000, engineHours: null },
];

export const demoComponents: readonly Component[] = [
  { id: 'blue-engine-oil', truckId: 'blue-cascadia', name: 'Engine oil', category: 'Engine' },
  { id: 'blue-fuel-filter', truckId: 'blue-cascadia', name: 'Fuel filter', category: 'Fuel system' },
  { id: 'white-engine-oil', truckId: 'white-t680', name: 'Engine oil', category: 'Engine' },
];

export const demoVisits: readonly ServiceVisit[] = [
  { id: 'visit-blue-1', truckId: 'blue-cascadia', servicedOn: '2026-10-01', mileage: 798000, shop: 'Fictional demo shop', items: [
    { id: 'item-blue-1', componentId: 'blue-engine-oil', action: 'replace' },
    { id: 'item-blue-2', componentId: 'blue-fuel-filter', action: 'replace' },
  ] },
  { id: 'visit-white-1', truckId: 'white-t680', servicedOn: '2026-09-01', mileage: 640000, items: [
    { id: 'item-white-1', componentId: 'white-engine-oil', action: 'replace' },
  ] },
];

export const demoPlans: readonly MaintenancePlan[] = [
  { id: 'plan-blue-oil', truckId: 'blue-cascadia', componentId: 'blue-engine-oil', action: 'replace', target: { mode: 'interval', measure: 'miles', amount: 25000 }, dueSoonWithin: 2000, source: { kind: 'owner', label: 'Fictional owner demo interval', fictional: true } },
];

export const demoRecommendations: readonly Recommendation[] = [
  { id: 'recommendation-blue-1', truckId: 'blue-cascadia', componentId: 'blue-fuel-filter', text: 'Fictional example: review the recorded fuel-filter service date before planning the next visit.', recordedOn: '2026-12-01', author: 'Demo expert (fictional)', priority: 'routine', source: { kind: 'expert', label: 'Fictional example, not expert advice', fictional: true } },
];
