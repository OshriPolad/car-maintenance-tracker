import type { ServiceTemplate, Vehicle } from "../types";

export type VehicleMatchInput = Pick<Vehicle, "make" | "model" | "year" | "fuelType">;

/**
 * Normalizes registry/template text: trims, uppercases, and collapses
 * any sequence of spaces or dashes into a single space.
 */
export function normalizeRegistryText(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, " ");
}

/**
 * Finds all service template rows matching a vehicle by:
 * 1. Year within [yearFrom, yearTo] and exact fuelType.
 * 2. Registry match: normalized vehicle.make starts with one of registryMakes,
 *    and normalized vehicle.model equals one of registryModels.
 *    Falls back to exact normalized make/model match so existing seed data still works.
 */
export function findTemplatesForVehicle<
  T extends Pick<
    ServiceTemplate,
    "make" | "model" | "registryMakes" | "registryModels" | "yearFrom" | "yearTo" | "fuelType"
  >,
>(vehicle: VehicleMatchInput, templates: readonly T[]): T[] {
  const targetMake = normalizeRegistryText(vehicle.make);
  const targetModel = normalizeRegistryText(vehicle.model);

  return templates.filter((t) => {
    if (vehicle.year < t.yearFrom || vehicle.year > t.yearTo) {
      return false;
    }
    if (t.fuelType !== vehicle.fuelType) {
      return false;
    }

    const regMakes = t.registryMakes ?? [];
    const regModels = t.registryModels ?? [];

    const matchesRegistry =
      regMakes.some((rm) => {
        const normRm = normalizeRegistryText(rm);
        return normRm.length > 0 && (targetMake === normRm || targetMake.startsWith(`${normRm} `));
      }) && regModels.some((rm) => normalizeRegistryText(rm) === targetModel);

    if (matchesRegistry) {
      return true;
    }

    // Fallback: exact normalized make and model (preserves seed data compatibility)
    return (
      normalizeRegistryText(t.make) === targetMake && normalizeRegistryText(t.model) === targetModel
    );
  });
}
