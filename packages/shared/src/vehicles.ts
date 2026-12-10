import type { Vehicle } from "./types";

/** POST /api/vehicles - create a vehicle from a license plate and mileage. */
export interface CreateVehicleRequest {
  plate: string;
  currentKm: number;
  lastServiceKm?: number | null;
  lastServiceDate?: string | null;
}

/** PATCH /api/vehicles/:id - update mileage or the last-service baseline. */
export interface UpdateVehicleRequest {
  currentKm: number;
  lastServiceKm?: number | null;
  lastServiceDate?: string | null;
}

/** Vehicle returned by the API; ownership details are never exposed. */
export type VehicleResponse = Omit<Vehicle, "userId">;
