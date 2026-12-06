import type { ServiceTemplate, Vehicle } from "../types";

export type VehicleMatchInput = Pick<Vehicle, "make" | "model" | "year" | "fuelType">;

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Finds all service template rows matching a vehicle by make, model (case-insensitive),
 * model year within [yearFrom, yearTo], and fuelType. Returns [] when nothing matches.
 */
export function findTemplatesForVehicle<
  T extends Pick<ServiceTemplate, "make" | "model" | "yearFrom" | "yearTo" | "fuelType">,
>(vehicle: VehicleMatchInput, templates: readonly T[]): T[] {
  const targetMake = normalize(vehicle.make);
  const targetModel = normalize(vehicle.model);

  return templates.filter(
    (t) =>
      normalize(t.make) === targetMake &&
      normalize(t.model) === targetModel &&
      vehicle.year >= t.yearFrom &&
      vehicle.year <= t.yearTo &&
      t.fuelType === vehicle.fuelType,
  );
}
