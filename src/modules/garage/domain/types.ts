export interface Truck {
  readonly id: string;
  readonly name: string;
  readonly year: number;
  readonly make: string;
  readonly model: string;
  readonly engine: string | null;
  readonly mileage: number | null;
}
