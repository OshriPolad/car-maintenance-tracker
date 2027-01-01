import type { ServiceTemplate, Vehicle } from "../types";

export type VehicleMatchInput = Pick<Vehicle, "make" | "model" | "year" | "fuelType"> &
  Partial<Pick<Vehicle, "engineCode" | "modelCode">>;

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

/** Upper-cases a registry model code and drops everything that is not a letter or a digit. */
function normalizeModelCode(value: string | null | undefined): string {
  return (value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * true when the vehicle's registry model code (degem_nm) starts with one of the file's
 * model-code prefixes. The registry prints long codes ("ZWE211L-DEXNBW", sometimes "ZWE-211");
 * a file lists the part that identifies the car ("ZWE211"). Dashes and spaces are ignored.
 */
export function hasListedModelCode(
  template: Pick<ServiceTemplate, "registryModelCodes">,
  vehicleModelCode: string | null | undefined,
): boolean {
  const vehicleCode = normalizeModelCode(vehicleModelCode);
  if (vehicleCode.length === 0) return false;
  return (template.registryModelCodes ?? []).some((code) => {
    const prefix = normalizeModelCode(code);
    return prefix.length > 0 && vehicleCode.startsWith(prefix);
  });
}

/**
 * Model-code rule. The registry also gives one model name to cars that share an engine code
 * (a 2024 "YARIS" with engine M15A is the petrol car or the hybrid), so a vehicle file may
 * list the registry model codes it covers:
 * - file lists no codes: any vehicle passes.
 * - vehicle has a code: it must start with one of the file's codes.
 * - vehicle has no code (added before the lookup stored it): it passes. Names that must never
 *   match without a code go in registryStrictModels instead of registryModels.
 */
export function isModelCodeCompatible(
  template: Pick<ServiceTemplate, "registryModelCodes">,
  vehicleModelCode: string | null | undefined,
): boolean {
  if ((template.registryModelCodes ?? []).length === 0) return true;
  if (normalizeModelCode(vehicleModelCode).length === 0) return true;
  return hasListedModelCode(template, vehicleModelCode);
}

/**
 * Strict-year rule. Two generations of a car are often registered under one name in the same
 * model year (a 2021 "PICANTO" is the old engine or the new one). The file of the smaller
 * group lists that year in registryStrictYears: in such a year it matches only a vehicle
 * that carries one of the file's codes, so a vehicle without codes still gets exactly one
 * file (the other generation's). A vehicle with a model code is judged by it when the file
 * lists model codes; otherwise the engine code decides, when the file lists engine codes.
 */
export function passesStrictYear(
  template: Pick<
    ServiceTemplate,
    "registryStrictYears" | "registryModelCodes" | "registryEngineCodes"
  >,
  vehicle: Pick<Vehicle, "year"> & Partial<Pick<Vehicle, "engineCode" | "modelCode">>,
): boolean {
  if (!(template.registryStrictYears ?? []).includes(vehicle.year)) return true;
  const listsModelCodes = (template.registryModelCodes ?? []).length > 0;
  if (listsModelCodes && normalizeModelCode(vehicle.modelCode).length > 0) {
    return hasListedModelCode(template, vehicle.modelCode);
  }
  const vehicleCode = (vehicle.engineCode ?? "").trim().toUpperCase();
  if (vehicleCode.length === 0) return false;
  return (template.registryEngineCodes ?? []).some(
    (code) => code.trim().toUpperCase() === vehicleCode,
  );
}

/**
 * Finds all service template rows matching a vehicle by:
 * 1. Year within [yearFrom, yearTo] and a compatible fuelType (see isFuelCompatible).
 * 2. Registry match: normalized vehicle.make starts with one of registryMakes,
 *    and normalized vehicle.model equals one of registryModels, or equals one of
 *    registryStrictModels while the vehicle's model code is one of registryModelCodes.
 *    Falls back to exact normalized make/model match so existing seed data still works.
 * 3. Engine code, when the file lists codes (see isEngineCompatible).
 * 4. Model code, when the file lists codes (see isModelCodeCompatible).
 * 5. Strict years, when the file lists any (see passesStrictYear).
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
    | "registryModelCodes"
    | "registryStrictModels"
    | "registryStrictYears"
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
    if (!isModelCodeCompatible(t, vehicle.modelCode)) {
      return false;
    }
    if (!passesStrictYear(t, vehicle)) {
      return false;
    }

    const regMakes = t.registryMakes ?? [];
    const regModels = t.registryModels ?? [];
    const strictModels = t.registryStrictModels ?? [];

    const matchesRegistry =
      regMakes.some((rm) => {
        const normRm = normalizeRegistryText(rm);
        return normRm.length > 0 && (targetMake === normRm || targetMake.startsWith(`${normRm} `));
      }) &&
      (regModels.some((rm) => normalizeRegistryText(rm) === targetModel) ||
        (strictModels.some((rm) => normalizeRegistryText(rm) === targetModel) &&
          hasListedModelCode(t, vehicle.modelCode)));

    if (matchesRegistry) {
      return true;
    }

    // Fallback: exact normalized make and model (preserves seed data compatibility)
    return (
      normalizeRegistryText(t.make) === targetMake && normalizeRegistryText(t.model) === targetModel
    );
  });
}
