import type { Vehicle } from "./types";

/** POST /api/vehicles - create a vehicle from a license plate and mileage. */
export interface CreateVehicleRequest {
  plate: string;
  currentKm: number;
  /** Km at the last service. `null` or missing means the user does not know. */
  lastServiceKm?: number | null;
  /** Day of the last service, date only: "YYYY-MM-DD". `null` or missing means unknown. */
  lastServiceDate?: string | null;
}

/** PATCH /api/vehicles/:id - update mileage or the last-service baseline. */
export interface UpdateVehicleRequest {
  currentKm?: number;
  /** Km at the last service. `null` or missing means the user does not know. */
  lastServiceKm?: number | null;
  /** Day of the last service, date only: "YYYY-MM-DD". `null` or missing means unknown. */
  lastServiceDate?: string | null;
}

/** Vehicle returned by the API; ownership details are never exposed. */
export type VehicleResponse = Omit<Vehicle, "userId">;
