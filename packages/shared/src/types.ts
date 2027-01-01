// Shared domain types used by both apps/api and apps/web.
// Owner: Database & Service Engine (Ilay). Keep in sync with the Prisma schema.

export type UserRole = "PRIVATE" | "BUSINESS";

export type VehicleType = "CAR" | "MOTORCYCLE";
export type FuelType = "PETROL" | "DIESEL" | "HYBRID" | "PLUGIN_HYBRID" | "ELECTRIC";

export interface User {
  id: string;
  email: string;
  role: UserRole;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export interface Vehicle {
  id: string;
  userId: string;
  plate: string;
  make: string;
  model: string;
  year: number;
  vehicleType: VehicleType;
  fuelType: FuelType;
  /** Registry engine code (degem_manoa), when the plate lookup returned one. */
  engineCode?: string | null;
  /** Registry model code (degem_nm), e.g. "ZWE211L-DEXNBW", when the plate lookup returned one. */
  modelCode?: string | null;
  currentKm: number;
  kmUpdatedAt: string; // ISO timestamp
  lastServiceKm?: number | null;
  lastServiceDate?: string | null; // date only: "YYYY-MM-DD"
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export interface ServicePart {
  name: string;
  partNumber?: string;
  quantity: number | null;
  unit?: string;
  spec?: string;
  /** Shelf price range in NIS as the shops show it (per unit, pack or set). */
  priceMin?: number | null;
  priceMax?: number | null;
  /** Price range in NIS for the quantity this service needs. Present when it could be worked out. */
  totalMin?: number | null;
  totalMax?: number | null;
}

export interface ServiceCostBreakdown {
  type?: string;
  partsMin?: number | null;
  partsMax?: number | null;
  independentMin?: number | null;
  independentMax?: number | null;
  authorizedMin?: number | null;
  authorizedMax?: number | null;
  /**
   * What customers reported paying for this service (community data, for example Midrag).
   * A whole-visit price including VAT. Shown beside our own estimate, never mixed into it.
   */
  ownersPaid?: OwnersPaid | null;
}

export interface OwnersPaid {
  /** Hebrew, for example "טיפול תקופתי ליונדאי i20". Says how specific the figure is. */
  label: string;
  average: number;
  min: number;
  max: number;
  /** Hebrew name of the source, for example "דיווחי לקוחות באתר מידרג". */
  source: string;
  url?: string;
}

/** One recurring service item, e.g. "oil change every 15,000 km or 12 months". */
export interface ServiceTemplateItem {
  id: string;
  name: string;
  intervalKm: number | null;
  intervalMonths: number | null;
  firstAtKm?: number | null;
  actions: string[];
  parts: ServicePart[];
  costMin?: number | null;
  costMax?: number | null;
  cost?: ServiceCostBreakdown | null;
  sourcesCount?: number;
  verified?: boolean;
  notes?: string | null;
}

/** Database representation of a vehicle service template row. */
export interface ServiceTemplate {
  id: string;
  make: string;
  model: string;
  registryMakes?: string[];
  registryModels?: string[];
  /** Registry engine codes this vehicle file covers. Empty or missing: any engine. */
  registryEngineCodes?: string[];
  /** true: the file matches only a vehicle whose engine code is listed. */
  engineCodeRequired?: boolean;
  /** Registry model-code prefixes (degem_nm) this vehicle file covers. Empty or missing: any. */
  registryModelCodes?: string[];
  /** Registry names that match this file only for a vehicle whose model code is listed. */
  registryStrictModels?: string[];
  /**
   * Model years in which this file matches only a vehicle whose model code (or, when the file
   * lists no model codes, engine code) is one of the listed codes.
   */
  registryStrictYears?: number[];
  vehicleType?: VehicleType;
  yearFrom: number;
  yearTo: number;
  fuelType: FuelType;
  serviceKey: string;
  name: string;
  intervalKm: number | null;
  intervalMonths: number | null;
  firstAtKm: number | null;
  actions: string[];
  parts: ServicePart[];
  costMin: number | null;
  costMax: number | null;
  cost?: ServiceCostBreakdown | null;
  sourcesCount?: number;
  verified?: boolean;
  notes?: string | null;
  source: string;
}

/** A service that was actually performed on a vehicle. */
export interface ServiceRecord {
  id?: string;
  vehicleId?: string;
  serviceKey: string;
  date: string; // ISO date
  km: number;
  cost?: number | null;
  notes?: string | null;
  createdAt?: string;
}

export type ReminderType = "SERVICE" | "TEST" | "INSURANCE" | "UPDATE_KM";
export type ReminderStatus = "PENDING" | "SENT" | "DONE" | "FAILED";

export interface Reminder {
  id: string;
  vehicleId: string;
  type: ReminderType;
  dueDate: string | null; // ISO date
  dueKm: number | null;
  status: ReminderStatus;
  sentAt: string | null; // ISO timestamp
  createdAt: string; // ISO timestamp
}

export type DueStatus = "ok" | "due-soon" | "overdue";

export interface NextService {
  item: ServiceTemplateItem;
  dueAtKm: number | null;
  dueAtDate: string | null; // ISO date
  status: DueStatus;
  costMin: number | null;
  costMax: number | null;
  verified: boolean;
  assumed?: boolean;
}

export interface AskGarageService {
  item: ServiceTemplateItem;
  askGarage: true;
  notes: string | null;
  costMin: number | null;
  costMax: number | null;
  verified: boolean;
}

export interface NextServicesResult {
  scheduled: NextService[];
  askGarage: AskGarageService[];
}

export interface HealthResponse {
  status: "ok";
  db: "up" | "down";
  timestamp: string;
}

export interface VehicleLookupResult {
  plate: string;
  make: string;
  model: string;
  year: number;
  vehicleType: VehicleType;
  fuelType: FuelType;
  testValidUntil: string | null;
  /** Registry engine code (degem_manoa); absent when the registry has none. */
  engineCode?: string;
  /** Registry model code (degem_nm); absent when the registry has none. */
  modelCode?: string;
  /** true when a service schedule in the app matches this vehicle. Set by the lookup endpoint. */
  hasSchedule?: boolean;
}
