import type { Vehicle } from "./types";

/** POST /api/vehicles - create a vehicle from a license plate and initial mileage. */
export interface CreateVehicleRequest {
  plate: string;
  currentKm: number;
}

/** PATCH /api/vehicles/:id - update the vehicle's mileage. */
export interface UpdateVehicleRequest {
  currentKm: number;
}

/** Vehicle returned by the API; ownership details are never exposed. */
export type VehicleResponse = Omit<Vehicle, "userId">;
