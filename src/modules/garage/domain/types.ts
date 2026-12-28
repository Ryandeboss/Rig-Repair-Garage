// Shared domain contracts. Mileage is a read projection, not an editable profile field.
export interface Truck {
  readonly id: string;
  readonly name: string;
  readonly year: number;
  readonly make: string;
  readonly model: string;
  readonly engine: string | null;
  readonly mileage: number | null;
  readonly mileageRecordedOn?: string | null;
  readonly engineHours?: number | null;
  readonly nickname?: string | null;
  readonly vin?: string | null;
  readonly transmission?: string | null;
  readonly photoUrl?: string | null;
}

export type TruckInput = Pick<Truck, 'name' | 'year' | 'make' | 'model' | 'engine' | 'nickname' | 'vin' | 'transmission' | 'photoUrl'>;

export interface MileageReading {
  readonly id: string;
  readonly truckId: string;
  readonly recordedOn: string;
  readonly mileage: number;
  readonly engineHours: number | null;
  readonly correctsReadingId?: string;
  readonly correctionReason?: string;
}

export type MileageInput = Pick<MileageReading, 'recordedOn' | 'mileage' | 'engineHours'>;

export interface MileageCorrectionInput extends MileageInput {
  readonly correctionReason: string;
}

export interface MileageSaveResult {
  readonly reading: MileageReading;
  readonly truck: Truck;
}

export interface Component {
  readonly id: string;
  readonly truckId: string;
  readonly name: string;
  readonly category: string;
}

export type ComponentInput = Pick<Component, 'name' | 'category'>;

export interface ServiceItem {
  readonly id: string;
  readonly componentId: string;
  readonly action: string;
  readonly partBrand?: string;
  readonly partNumber?: string;
  readonly notes?: string;
}

export interface ServiceVisit {
  readonly id: string;
  readonly truckId: string;
  readonly servicedOn: string;
  readonly mileage: number | null;
  readonly engineHours?: number | null;
  readonly shop?: string;
  readonly costCents?: number;
  readonly notes?: string;
  readonly items: readonly ServiceItem[];
  readonly correctsVisitId?: string;
  readonly correctionReason?: string;
}

export type ServiceItemInput = Omit<ServiceItem, 'id'>;

export interface ServiceVisitInput extends Omit<ServiceVisit, 'id' | 'truckId' | 'items' | 'correctsVisitId' | 'correctionReason'> {
  readonly items: readonly ServiceItemInput[];
}

export interface ServiceVisitCorrectionInput extends ServiceVisitInput {
  readonly correctionReason: string;
}

export interface ServiceBaseline {
  readonly visitId: string;
  readonly itemId: string;
  readonly truckId: string;
  readonly componentId: string;
  readonly action: string;
  readonly servicedOn: string;
  readonly mileage: number | null;
  readonly engineHours: number | null;
}

export interface Source {
  readonly kind: 'owner' | 'manufacturer' | 'expert' | 'rrc-estimate';
  readonly label: string;
  readonly reference?: string;
  readonly fictional: boolean;
}

export type ServiceMeasure = 'miles' | 'days' | 'engine-hours';

export type ServiceTarget =
  | { readonly mode: 'interval'; readonly measure: ServiceMeasure; readonly amount: number }
  | { readonly mode: 'target'; readonly measure: 'miles' | 'engine-hours'; readonly value: number }
  | { readonly mode: 'target'; readonly measure: 'date'; readonly value: string };

export interface MaintenancePlan {
  readonly id: string;
  readonly truckId: string;
  readonly componentId: string;
  readonly action: string;
  readonly target: ServiceTarget;
  readonly dueSoonWithin: number;
  readonly source: Source;
}

export type MaintenancePlanInput = Omit<MaintenancePlan, 'id' | 'truckId'>;
export type TimingStatus = 'not-due' | 'due-soon' | 'due' | 'unknown';
export type TimingUnit = 'miles' | 'days' | 'engine-hours';

export interface PlanTiming {
  readonly plan: MaintenancePlan;
  readonly baseline: ServiceBaseline | null;
  readonly status: TimingStatus;
  readonly unit: TimingUnit;
  readonly nextTarget: number | string | null;
  readonly currentValue: number | string | null;
  readonly currentRecordedOn: string | null;
  readonly elapsed: number | null;
  readonly remaining: number | null;
  readonly reason: string;
}

export interface ComponentTiming {
  readonly component: Component;
  readonly status: TimingStatus;
  readonly rules: readonly PlanTiming[];
  readonly hasUnknownRules: boolean;
}

export interface Recommendation {
  readonly id: string;
  readonly truckId: string;
  readonly componentId: string | null;
  readonly text: string;
  readonly recordedOn: string;
  readonly author: string;
  readonly priority: 'routine' | 'attention' | 'high';
  readonly source: Source;
}

export type RecommendationInput = Omit<Recommendation, 'id' | 'truckId'>;
