import type { Truck } from '../domain/types';

// Fictional development data, not real customer records.
export const demoTrucks: readonly Truck[] = [
  { id: 'blue-cascadia', name: 'Blue Cascadia', year: 2019, make: 'Freightliner', model: 'Cascadia', engine: 'Detroit DD15', mileage: 812430 },
  { id: 'white-t680', name: 'White T680', year: 2020, make: 'Kenworth', model: 'T680', engine: 'PACCAR MX-13', mileage: 650000 },
];
