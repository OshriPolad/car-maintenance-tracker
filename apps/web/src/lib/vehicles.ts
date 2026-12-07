import type { CreateVehicleRequest, VehicleLookupResult, VehicleResponse } from "@cmt/shared";
import { apiGet, apiPost } from "./api";
import type { StatusMessages } from "./errors";

/** What GET /vehicles/lookup/:plate returns (`testValidUntil` = end of the annual test, or null). */
export type PlateLookup = VehicleLookupResult;

/** Searches data.gov.il (through our API) for a plate. Needs login. */
export function lookupPlate(plate: string): Promise<PlateLookup> {
  return apiGet<PlateLookup>(`/vehicles/lookup/${encodeURIComponent(plate)}`);
}

/** Saves the vehicle for the logged-in user. The API looks the plate up again itself. */
export function createVehicle(request: CreateVehicleRequest): Promise<VehicleResponse> {
  return apiPost<VehicleResponse>("/vehicles", request);
}

/** The logged-in user's vehicles, newest first. */
export function listVehicles(): Promise<VehicleResponse[]> {
  return apiGet<VehicleResponse[]>("/vehicles");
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
