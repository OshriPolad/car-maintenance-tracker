import * as fs from "node:fs";
import * as path from "node:path";

export const VALID_VEHICLE_TYPES = ["CAR", "MOTORCYCLE"] as const;
export const VALID_FUEL_TYPES = [
  "PETROL",
  "DIESEL",
  "HYBRID",
  "PLUGIN_HYBRID",
  "ELECTRIC",
] as const;

export interface RawServiceCost {
  type?: string;
  partsMin?: number | null;
  partsMax?: number | null;
  independentMin?: number | null;
  independentMax?: number | null;
  authorizedMin?: number | null;
  authorizedMax?: number | null;
  /** What customers reported paying for this service (community data), shown beside our estimate. */
  ownersPaid?: {
    label: string;
    average: number;
    min: number;
    max: number;
    source: string;
    url?: string;
  } | null;
}

export interface RawServiceItem {
  id: string;
  name: string;
  intervalKm: number | null;
  intervalMonths: number | null;
  firstAtKm?: number | null;
  actions: string[];
  parts: unknown[];
  sourcesCount: number;
  sourceIds: string[];
  /** Research notes for the team, in English. Never shown to users. */
  notes?: string | null;
  /** Short note for the USER, in Hebrew. This is what the app shows. */
  noteHe?: string | null;
  cost?: RawServiceCost | null;
  costMin?: number | null;
  costMax?: number | null;
}

export interface RawTemplateFile {
  make: string;
  model: string;
  registry: {
    makes: string[];
    models: string[];
    /** Registry engine codes (degem_manoa) the file covers. Missing or empty: any engine. */
    engineCodes?: string[];
    /** true: match only a vehicle whose engine code is listed. */
    engineCodeRequired?: boolean;
  };
  vehicleType: (typeof VALID_VEHICLE_TYPES)[number];
  yearFrom: number;
  yearTo: number;
  engine: {
    fuelType: (typeof VALID_FUEL_TYPES)[number];
    displacementCc?: number | null;
    engineCode?: string | null;
    transmission?: string | null;
    note?: string | null;
  };
  collectedBy: string;
  collectedAt?: string;
  verified: boolean;
  sources: Array<{ id: string; title?: string; type?: string; url?: string }>;
  services: RawServiceItem[];
  missing?: string[];
  status: string;
}

export interface ValidationResult {
  fileName: string;
  data?: RawTemplateFile;
  errors: string[];
}

function isPositiveOrNull(val: unknown): val is number | null {
  return val === null || (typeof val === "number" && Number.isFinite(val) && val > 0);
}

function isNonEmptyStringArray(val: unknown): val is string[] {
  return (
    Array.isArray(val) &&
    val.length > 0 &&
    val.every((item) => typeof item === "string" && item.trim() !== "")
  );
}

export function validateTemplateObject(fileName: string, raw: unknown): ValidationResult {
  const errors: string[] = [];

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { fileName, errors: ["Root value must be a JSON object"] };
  }

  const obj = raw as Record<string, unknown>;

  if (typeof obj.make !== "string" || obj.make.trim() === "") {
    errors.push("Missing or empty 'make'");
  }
  if (typeof obj.model !== "string" || obj.model.trim() === "") {
    errors.push("Missing or empty 'model'");
  }
  if (!obj.registry || typeof obj.registry !== "object" || Array.isArray(obj.registry)) {
    errors.push(`[${fileName}] Missing or invalid 'registry' object`);
  } else {
    const registry = obj.registry as Record<string, unknown>;
    if (!isNonEmptyStringArray(registry.makes)) {
      errors.push(`[${fileName}] 'registry.makes' must be a non-empty array of strings`);
    }
    if (!isNonEmptyStringArray(registry.models)) {
      errors.push(`[${fileName}] 'registry.models' must be a non-empty array of strings`);
    }
    if (registry.engineCodes !== undefined && !isNonEmptyStringArray(registry.engineCodes)) {
      errors.push(`[${fileName}] 'registry.engineCodes' must be a non-empty array of strings`);
    }
    if (
      registry.engineCodeRequired !== undefined &&
      typeof registry.engineCodeRequired !== "boolean"
    ) {
      errors.push(`[${fileName}] 'registry.engineCodeRequired' must be a boolean`);
    }
    if (registry.engineCodeRequired === true && !isNonEmptyStringArray(registry.engineCodes)) {
      errors.push(`[${fileName}] 'registry.engineCodeRequired' needs 'registry.engineCodes'`);
    }
  }
  if (
    typeof obj.vehicleType !== "string" ||
    !(VALID_VEHICLE_TYPES as readonly string[]).includes(obj.vehicleType)
  ) {
    errors.push(
      `Invalid 'vehicleType': ${String(obj.vehicleType)} (expected ${VALID_VEHICLE_TYPES.join(" | ")})`,
    );
  }
  if (typeof obj.yearFrom !== "number" || !Number.isInteger(obj.yearFrom)) {
    errors.push("'yearFrom' must be an integer");
  }
  if (typeof obj.yearTo !== "number" || !Number.isInteger(obj.yearTo)) {
    errors.push("'yearTo' must be an integer");
  }
  if (
    typeof obj.yearFrom === "number" &&
    typeof obj.yearTo === "number" &&
    obj.yearFrom > obj.yearTo
  ) {
    errors.push(`'yearFrom' (${obj.yearFrom}) must be <= 'yearTo' (${obj.yearTo})`);
  }
  if (typeof obj.verified !== "boolean") {
    errors.push("'verified' must be a boolean");
  }
  if (typeof obj.status !== "string" || obj.status.trim() === "") {
    errors.push("Missing or empty 'status'");
  }
  if (typeof obj.collectedBy !== "string" || obj.collectedBy.trim() === "") {
    errors.push("Missing or empty 'collectedBy'");
  }

  if (!obj.engine || typeof obj.engine !== "object" || Array.isArray(obj.engine)) {
    errors.push("Missing or invalid 'engine' object");
  } else {
    const engine = obj.engine as Record<string, unknown>;
    if (
      typeof engine.fuelType !== "string" ||
      !(VALID_FUEL_TYPES as readonly string[]).includes(engine.fuelType)
    ) {
      errors.push(
        `Invalid 'engine.fuelType': ${String(engine.fuelType)} (expected ${VALID_FUEL_TYPES.join(" | ")})`,
      );
    }
  }

  const validSourceIds = new Set<string>();
  if (!Array.isArray(obj.sources) || obj.sources.length === 0) {
    errors.push("'sources' must be a non-empty array");
  } else {
    obj.sources.forEach((src, idx) => {
      if (!src || typeof src !== "object" || typeof (src as { id?: unknown }).id !== "string") {
        errors.push(`sources[${idx}] is missing a string 'id'`);
      } else {
        const id = (src as { id: string }).id.trim();
        if (!id) {
          errors.push(`sources[${idx}] has an empty 'id'`);
        } else if (validSourceIds.has(id)) {
          errors.push(`Duplicate source id '${id}' in 'sources'`);
        } else {
          validSourceIds.add(id);
        }
      }
    });
  }

  if (!Array.isArray(obj.services) || obj.services.length === 0) {
    errors.push("'services' must be a non-empty array");
  } else {
    const seenServiceIds = new Set<string>();

    obj.services.forEach((svc, idx) => {
      if (!svc || typeof svc !== "object" || Array.isArray(svc)) {
        errors.push(`services[${idx}] must be an object`);
        return;
      }
      const s = svc as Record<string, unknown>;

      if (typeof s.id !== "string" || s.id.trim() === "") {
        errors.push(`services[${idx}] missing or empty 'id'`);
      } else if (seenServiceIds.has(s.id)) {
        errors.push(`Duplicate service id '${s.id}'`);
      } else {
        seenServiceIds.add(s.id);
      }

      if (typeof s.name !== "string" || s.name.trim() === "") {
        errors.push(`services[${idx}] (${String(s.id)}) missing or empty 'name'`);
      }

      if (!isPositiveOrNull(s.intervalKm)) {
        errors.push(
          `services[${idx}] (${String(s.id)}) 'intervalKm' must be a positive number or null`,
        );
      }
      if (!isPositiveOrNull(s.intervalMonths)) {
        errors.push(
          `services[${idx}] (${String(s.id)}) 'intervalMonths' must be a positive number or null`,
        );
      }
      if (s.firstAtKm !== undefined && !isPositiveOrNull(s.firstAtKm)) {
        errors.push(
          `services[${idx}] (${String(s.id)}) 'firstAtKm' must be a positive number, null, or omitted`,
        );
      }

      if (!Array.isArray(s.actions)) {
        errors.push(`services[${idx}] (${String(s.id)}) 'actions' must be an array`);
      }
      if (!Array.isArray(s.parts)) {
        errors.push(`services[${idx}] (${String(s.id)}) 'parts' must be an array`);
      }

      if (typeof s.sourcesCount !== "number" || s.sourcesCount < 0) {
        errors.push(
          `services[${idx}] (${String(s.id)}) 'sourcesCount' must be a non-negative number`,
        );
      }

      if (!Array.isArray(s.sourceIds)) {
        errors.push(`services[${idx}] (${String(s.id)}) 'sourceIds' must be an array`);
      } else {
        for (const sid of s.sourceIds) {
          if (typeof sid !== "string" || !validSourceIds.has(sid)) {
            errors.push(
              `services[${idx}] (${String(s.id)}) references unknown sourceId '${String(sid)}'`,
            );
          }
        }
      }
    });
  }

  return {
    fileName,
    data: errors.length === 0 ? (obj as unknown as RawTemplateFile) : undefined,
    errors,
  };
}

export function getDefaultTemplatesDir(): string {
  return path.resolve(__dirname, "../../../data/service-templates");
}

export function validateAllTemplates(dirPath = getDefaultTemplatesDir()): ValidationResult[] {
  const entries = fs
    .readdirSync(dirPath)
    .filter((f) => f.endsWith(".json") && !f.startsWith("_"))
    .sort();

  return entries.map((fileName) => {
    const fullPath = path.join(dirPath, fileName);
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      return validateTemplateObject(fileName, parsed);
    } catch (err) {
      return {
        fileName,
        errors: [`Invalid JSON syntax: ${(err as Error).message}`],
      };
    }
  });
}

if (require.main === module) {
  const results = validateAllTemplates();
  const failed = results.filter((r) => r.errors.length > 0);

  if (results.length === 0) {
    console.error("No template JSON files found.");
    process.exit(1);
  }

  if (failed.length > 0) {
    console.error(`Template validation failed (${failed.length}/${results.length} files):`);
    for (const f of failed) {
      console.error(`\n  ${f.fileName}:`);
      for (const err of f.errors) {
        console.error(`    - ${err}`);
      }
    }
    process.exit(1);
  }

  console.log(`Validated ${results.length} service template files successfully.`);
}
