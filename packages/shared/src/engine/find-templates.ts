import type { ServiceTemplate, Vehicle } from "../types";

export type VehicleMatchInput = Pick<Vehicle, "make" | "model" | "year" | "fuelType"> &
  Partial<Pick<Vehicle, "engineCode">>;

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
 * The registry reports a non-plug-in hybrid as "בנזין", so the plate lookup returns
 * PETROL for a hybrid car. A HYBRID template therefore accepts HYBRID or PETROL;
 * every other template needs an equal fuel type. This is safe because the registry
 * model names of the hybrid files ("COROLLA SDN HSD", "KONA HYBRID") do not appear
 * in any petrol file.
 */
export function isFuelCompatible(
  templateFuel: ServiceTemplate["fuelType"],
  vehicleFuel: Vehicle["fuelType"],
): boolean {
  if (templateFuel === vehicleFuel) return true;
  return templateFuel === "HYBRID" && vehicleFuel === "PETROL";
}

/**
 * Engine rule. The registry gives one model name to cars with different engines
 * (a 2023 "SPORTAGE" is the 1.6 turbo or the 2.0), so a vehicle file may list the
 * registry engine codes it covers:
 * - file lists no codes: any vehicle passes (the behaviour before engine codes existed).
 * - vehicle has a code: it must be one of the file's codes.
 * - vehicle has no code (added before the lookup stored it): it passes, unless the file
 *   sets engineCodeRequired. That flag marks the second file of a shared name, so a
 *   vehicle without a code still gets exactly one file.
 */
export function isEngineCompatible(
  template: Pick<ServiceTemplate, "registryEngineCodes" | "engineCodeRequired">,
  vehicleEngineCode: string | null | undefined,
): boolean {
  const codes = (template.registryEngineCodes ?? []).map((c) => c.trim().toUpperCase());
  const vehicleCode = (vehicleEngineCode ?? "").trim().toUpperCase();
  if (codes.length === 0) return true;
  if (vehicleCode.length === 0) return template.engineCodeRequired !== true;
  return codes.includes(vehicleCode);
}

/**
 * Finds all service template rows matching a vehicle by:
 * 1. Year within [yearFrom, yearTo] and a compatible fuelType (see isFuelCompatible).
 * 2. Registry match: normalized vehicle.make starts with one of registryMakes,
 *    and normalized vehicle.model equals one of registryModels.
 *    Falls back to exact normalized make/model match so existing seed data still works.
 * 3. Engine code, when the file lists codes (see isEngineCompatible).
 */
export function findTemplatesForVehicle<
  T extends Pick<
    ServiceTemplate,
    | "make"
    | "model"
    | "registryMakes"
    | "registryModels"
    | "registryEngineCodes"
    | "engineCodeRequired"
    | "yearFrom"
    | "yearTo"
    | "fuelType"
  >,
>(vehicle: VehicleMatchInput, templates: readonly T[]): T[] {
  const targetMake = normalizeRegistryText(vehicle.make);
  const targetModel = normalizeRegistryText(vehicle.model);

  return templates.filter((t) => {
    if (vehicle.year < t.yearFrom || vehicle.year > t.yearTo) {
      return false;
    }
    if (!isFuelCompatible(t.fuelType, vehicle.fuelType)) {
      return false;
    }
    if (!isEngineCompatible(t, vehicle.engineCode)) {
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
