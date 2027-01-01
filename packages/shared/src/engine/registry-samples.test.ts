import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { FuelType } from "../types";
import { findTemplatesForVehicle } from "./find-templates";

/**
 * Runs the matcher over real registry output: every sample in
 * data/service-templates/_registry-samples.json must match exactly the file
 * named in `expectedFile`, or nothing when it is null.
 */
const DATA_DIR = join(__dirname, "../../../../data/service-templates");

interface TemplateFile {
  make: string;
  model: string;
  registry: {
    makes: string[];
    models: string[];
    engineCodes?: string[];
    engineCodeRequired?: boolean;
    modelCodes?: string[];
    strictModels?: string[];
    strictYears?: number[];
  };
  yearFrom: number;
  yearTo: number;
  engine: { fuelType: FuelType };
}

interface Sample {
  make: string;
  model: string;
  year: number;
  registryFuel: string;
  /** Registry engine code (degem_manoa); samples without one behave like an older vehicle. */
  engineCode?: string;
  /** Registry model code (degem_nm); samples without one behave like an older vehicle. */
  modelCode?: string;
  expectedFile: string | null;
}

// Same mapping as the plate lookup: a non-plug-in hybrid arrives as "בנזין" -> PETROL.
const REGISTRY_FUEL: Record<string, FuelType> = {
  בנזין: "PETROL",
  דיזל: "DIESEL",
  חשמל: "ELECTRIC",
};

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(DATA_DIR, name), "utf8")) as T;
}

const templates = readdirSync(DATA_DIR)
  .filter((name) => name.endsWith(".json") && !name.startsWith("_"))
  .map((file) => {
    const data = readJson<TemplateFile>(file);
    return {
      file,
      make: data.make,
      model: data.model,
      registryMakes: data.registry.makes,
      registryModels: data.registry.models,
      registryEngineCodes: data.registry.engineCodes,
      engineCodeRequired: data.registry.engineCodeRequired,
      registryModelCodes: data.registry.modelCodes ?? [],
      registryStrictModels: data.registry.strictModels ?? [],
      registryStrictYears: data.registry.strictYears ?? [],
      yearFrom: data.yearFrom,
      yearTo: data.yearTo,
      fuelType: data.engine.fuelType,
    };
  });

const { samples } = readJson<{ samples: Sample[] }>("_registry-samples.json");

describe("findTemplatesForVehicle against real registry samples", () => {
  it("has samples and template files to test", () => {
    expect(samples.length).toBeGreaterThanOrEqual(40);
    expect(templates.length).toBeGreaterThanOrEqual(26);
  });

  it.each(
    samples.map(
      (s) =>
        [
          `${s.make} / ${s.model} / ${s.year}${s.engineCode ? ` / ${s.engineCode}` : ""}${s.modelCode ? ` / ${s.modelCode}` : ""}`,
          s,
        ] as const,
    ),
  )("%s", (_label, sample) => {
    const fuelType = REGISTRY_FUEL[sample.registryFuel];
    expect(fuelType, `unknown registry fuel "${sample.registryFuel}"`).toBeDefined();

    const matched = findTemplatesForVehicle(
      {
        make: sample.make,
        model: sample.model,
        year: sample.year,
        fuelType,
        engineCode: sample.engineCode,
        modelCode: sample.modelCode,
      },
      templates,
    ).map((t) => t.file);

    expect(matched).toEqual(sample.expectedFile ? [sample.expectedFile] : []);
  });
});
