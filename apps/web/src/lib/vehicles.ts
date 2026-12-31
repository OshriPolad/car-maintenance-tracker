import type {
  CreateVehicleRequest,
  UpdateVehicleRequest,
  VehicleLookupResult,
  VehicleResponse,
} from "@cmt/shared";
import { apiDelete, apiGet, apiPatch, apiPost } from "./api";
import type { StatusMessages } from "./errors";

/** What GET /vehicles/lookup/:plate returns (`testValidUntil` = end of the annual test, or null). */
export type PlateLookup = VehicleLookupResult;

/** Searches data.gov.il (through our API) for a plate. Needs login. */
export function lookupPlate(plate: string): Promise<PlateLookup> {
  return apiGet<PlateLookup>(`/vehicles/lookup/${encodeURIComponent(plate)}`);
}

/** Asks the app to add a service schedule for this vehicle's model. */
export function requestSchedule(plate: string): Promise<void> {
  return apiPost<void>(`/vehicles/lookup/${encodeURIComponent(plate)}/request-schedule`, undefined);
}

/** Saves the vehicle for the logged-in user. The API looks the plate up again itself. */
export function createVehicle(request: CreateVehicleRequest): Promise<VehicleResponse> {
  return apiPost<VehicleResponse>("/vehicles", request);
}

/** The logged-in user's vehicles, newest first. */
export function listVehicles(): Promise<VehicleResponse[]> {
  return apiGet<VehicleResponse[]>("/vehicles");
}

/** One vehicle of the logged-in user. Another user's vehicle answers 404. */
export function getVehicle(id: string): Promise<VehicleResponse> {
  return apiGet<VehicleResponse>(`/vehicles/${encodeURIComponent(id)}`);
}

/** Updates the current km (and, optionally, the last-service baseline). */
export function updateVehicle(id: string, request: UpdateVehicleRequest): Promise<VehicleResponse> {
  return apiPatch<VehicleResponse>(`/vehicles/${encodeURIComponent(id)}`, request);
}

export function deleteVehicle(id: string): Promise<void> {
  return apiDelete(`/vehicles/${encodeURIComponent(id)}`);
}

const PLATE_NOT_FOUND = "לא מצאנו רכב עם מספר הרישוי הזה. בדקו את המספר ונסו שוב";
const REGISTRY_UNAVAILABLE = "לא הצלחנו להתחבר לנתוני משרד התחבורה. נסו שוב בעוד כמה דקות";

export const LOOKUP_ERROR_MESSAGES: StatusMessages = {
  400: "מספר הרישוי אינו תקין",
  404: PLATE_NOT_FOUND,
  429: "בוצעו יותר מדי חיפושים, נסו שוב בעוד דקה",
  502: REGISTRY_UNAVAILABLE,
};

export const CREATE_ERROR_MESSAGES: StatusMessages = {
  400: "מספר הרישוי או הקילומטראז׳ אינם תקינים",
  404: PLATE_NOT_FOUND,
  409: "הרכב כבר קיים אצלך",
  502: REGISTRY_UNAVAILABLE,
};

/** Shown when the API refuses a new vehicle because the account already has 20. */
export const VEHICLE_LIMIT_MESSAGE = "אפשר לשמור עד 20 רכבים בחשבון. מחקו רכב כדי להוסיף חדש";

export const VEHICLE_ERROR_MESSAGES: StatusMessages = {
  400: "הקילומטראז׳ אינו תקין",
  404: "הרכב לא נמצא. ייתכן שהוא נמחק",
};
