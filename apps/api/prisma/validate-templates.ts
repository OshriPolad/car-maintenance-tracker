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
export const VALID_EVIDENCE_TYPES = ["service-booklet", "invoice", "importer-document"] as const;
export const VALID_VERIFICATION_RESULTS = ["confirmed", "corrected", "not-in-evidence"] as const;

export interface RawVerificationEvidence {
  id: string;
  type: (typeof VALID_EVIDENCE_TYPES)[number];
  vehicleYear: number;
  engine?: string;
  receivedOn: string;
  heldBy: string;
  pages: string;
}

export interface RawVerificationService {
  serviceId: string;
  result: (typeof VALID_VERIFICATION_RESULTS)[number];
  evidenceIds: string[];
  previous?: {
    intervalKm: number | null;
    intervalMonths: number | null;
    firstAtKm: number | null;
  };
}

export interface RawVerification {
  checkedBy: string;
  checkedOn: string;
  evidence: RawVerificationEvidence[];
  services: RawVerificationService[];
}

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
    /** Registry model-code prefixes (degem_nm) the file covers. Missing or empty: any. */
    modelCodes?: string[];
    /** Registry names that match this file only for a vehicle whose model code is listed. */
    strictModels?: string[];
    /** Model years in which the file matches only a vehicle carrying one of its codes. */
    strictYears?: number[];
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
  verification?: RawVerification;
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

function isValidIsoDate(val: unknown): val is string {
  if (typeof val !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    return false;
  }
  const [y, m, d] = val.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidPrevious(val: unknown): boolean {
  if (!val || typeof val !== "object" || Array.isArray(val)) return false;
  const keys = Object.keys(val).sort();
  if (keys.length !== 3) return false;
  if (keys[0] !== "firstAtKm" || keys[1] !== "intervalKm" || keys[2] !== "intervalMonths") {
    return false;
  }
  const p = val as Record<string, unknown>;
  return (
    isPositiveOrNull(p.intervalKm) &&
    isPositiveOrNull(p.intervalMonths) &&
    isPositiveOrNull(p.firstAtKm)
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
    // A file may list only strict names (matched by model code); then 'models' is an empty array.
    const onlyStrictNames =
      Array.isArray(registry.models) &&
      registry.models.length === 0 &&
      isNonEmptyStringArray(registry.strictModels);
    if (!isNonEmptyStringArray(registry.models) && !onlyStrictNames) {
      errors.push(
        `[${fileName}] 'registry.models' must be a non-empty array of strings (or empty when 'registry.strictModels' is given)`,
      );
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
    if (registry.modelCodes !== undefined && !isNonEmptyStringArray(registry.modelCodes)) {
      errors.push(`[${fileName}] 'registry.modelCodes' must be a non-empty array of strings`);
    }
    if (registry.strictModels !== undefined && !isNonEmptyStringArray(registry.strictModels)) {
      errors.push(`[${fileName}] 'registry.strictModels' must be a non-empty array of strings`);
    }
    if (
      isNonEmptyStringArray(registry.strictModels) &&
      !isNonEmptyStringArray(registry.modelCodes)
    ) {
      errors.push(`[${fileName}] 'registry.strictModels' needs 'registry.modelCodes'`);
    }
    if (registry.strictYears !== undefined) {
      const years: unknown = registry.strictYears;
      const from = typeof obj.yearFrom === "number" ? obj.yearFrom : Number.NEGATIVE_INFINITY;
      const to = typeof obj.yearTo === "number" ? obj.yearTo : Number.POSITIVE_INFINITY;
      const validYears =
        Array.isArray(years) &&
        years.length > 0 &&
        years.every((y) => typeof y === "number" && Number.isInteger(y) && y >= from && y <= to);
      if (!validYears) {
        errors.push(
          `[${fileName}] 'registry.strictYears' must be a non-empty array of years inside yearFrom-yearTo`,
        );
      }
      if (
        !isNonEmptyStringArray(registry.modelCodes) &&
        !isNonEmptyStringArray(registry.engineCodes)
      ) {
        errors.push(
          `[${fileName}] 'registry.strictYears' needs 'registry.modelCodes' or 'registry.engineCodes'`,
        );
      }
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

  const servicesById = new Map<string, Record<string, unknown>>();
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
        servicesById.set(s.id, s);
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

  // Verification rules (R1-R23)
  if (obj.verification === undefined) {
    if (obj.verified === true) {
      errors.push("'verified' is true but 'verification' is missing");
    }
  } else if (
    !obj.verification ||
    typeof obj.verification !== "object" ||
    Array.isArray(obj.verification)
  ) {
    errors.push("'verification' must be an object");
  } else {
    const v = obj.verification as Record<string, unknown>;

    if (typeof v.checkedBy !== "string" || v.checkedBy.trim() === "") {
      errors.push("verification.checkedBy is missing or empty");
    }
    if (!isValidIsoDate(v.checkedOn)) {
      errors.push("verification.checkedOn must be a date in the form YYYY-MM-DD");
    }

    const validEvidenceIds = new Set<string>();
    if (!Array.isArray(v.evidence) || v.evidence.length === 0) {
      errors.push("verification.evidence must be a non-empty array");
    } else {
      v.evidence.forEach((item, i) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          errors.push(`verification.evidence[${i}] is missing a string 'id'`);
          return;
        }
        const ev = item as Record<string, unknown>;

        if (typeof ev.id !== "string" || ev.id.trim() === "") {
          errors.push(`verification.evidence[${i}] is missing a string 'id'`);
        } else if (validEvidenceIds.has(ev.id)) {
          errors.push(`Duplicate evidence id '${ev.id}' in 'verification.evidence'`);
        } else {
          validEvidenceIds.add(ev.id);
        }

        if (
          typeof ev.type !== "string" ||
          !(VALID_EVIDENCE_TYPES as readonly string[]).includes(ev.type)
        ) {
          errors.push(
            `verification.evidence[${i}] has invalid 'type': ${String(ev.type)} (expected ${VALID_EVIDENCE_TYPES.join(" | ")})`,
          );
        }

        const yearFrom = obj.yearFrom;
        const yearTo = obj.yearTo;
        if (
          typeof ev.vehicleYear !== "number" ||
          !Number.isInteger(ev.vehicleYear) ||
          typeof yearFrom !== "number" ||
          typeof yearTo !== "number" ||
          ev.vehicleYear < yearFrom ||
          ev.vehicleYear > yearTo
        ) {
          errors.push(
            `verification.evidence[${i}] 'vehicleYear' must be an integer between ${String(yearFrom)} and ${String(yearTo)}`,
          );
        }

        if (!isValidIsoDate(ev.receivedOn)) {
          errors.push(
            `verification.evidence[${i}] 'receivedOn' must be a date in the form YYYY-MM-DD`,
          );
        }

        for (const field of ["heldBy", "pages"] as const) {
          if (typeof ev[field] !== "string" || (ev[field] as string).trim() === "") {
            errors.push(`verification.evidence[${i}] is missing '${field}'`);
          }
        }
      });
    }

    const resultByServiceId = new Map<string, string>();
    if (!Array.isArray(v.services)) {
      errors.push("verification.services must be an array");
    } else {
      const seenVerifServiceIds = new Set<string>();

      v.services.forEach((entry, i) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
          errors.push(`verification.services[${i}] references unknown service '${String(entry)}'`);
          return;
        }
        const s = entry as Record<string, unknown>;
        const serviceId = typeof s.serviceId === "string" ? s.serviceId : String(s.serviceId);

        if (typeof s.serviceId !== "string" || !servicesById.has(s.serviceId)) {
          errors.push(`verification.services[${i}] references unknown service '${serviceId}'`);
        } else if (seenVerifServiceIds.has(s.serviceId)) {
          errors.push(`Duplicate service '${s.serviceId}' in 'verification.services'`);
        } else {
          seenVerifServiceIds.add(s.serviceId);
          if (typeof s.result === "string") {
            resultByServiceId.set(s.serviceId, s.result);
          }
        }

        const isValidResult =
          typeof s.result === "string" &&
          (VALID_VERIFICATION_RESULTS as readonly string[]).includes(s.result);
        if (!isValidResult) {
          errors.push(
            `verification.services[${i}] (${serviceId}) has invalid 'result': ${String(s.result)}`,
          );
        }

        if (s.result === "confirmed" || s.result === "corrected") {
          const validIds =
            Array.isArray(s.evidenceIds) &&
            s.evidenceIds.length > 0 &&
            s.evidenceIds.every((eid) => typeof eid === "string" && validEvidenceIds.has(eid));
          if (!validIds) {
            errors.push(
              `verification.services[${i}] (${serviceId}) needs at least one known evidence id`,
            );
          }
        } else if (s.result === "not-in-evidence") {
          if (!Array.isArray(s.evidenceIds) || s.evidenceIds.length !== 0) {
            errors.push(
              `verification.services[${i}] (${serviceId}) must have empty 'evidenceIds' when the result is not-in-evidence`,
            );
          }
        }

        if (s.result === "corrected") {
          if (!isValidPrevious(s.previous)) {
            errors.push(
              `verification.services[${i}] (${serviceId}) 'previous' must hold intervalKm, intervalMonths and firstAtKm`,
            );
          }
        } else if (s.previous !== undefined) {
          errors.push(
            `verification.services[${i}] (${serviceId}) may have 'previous' only when the result is corrected`,
          );
        }

        if (
          (s.result === "confirmed" || s.result === "corrected") &&
          typeof s.serviceId === "string" &&
          servicesById.has(s.serviceId)
        ) {
          const svc = servicesById.get(s.serviceId)!;
          if (svc.intervalKm === null && svc.intervalMonths === null) {
            errors.push(
              `verification.services[${i}] (${serviceId}) is ${s.result} but the service has no interval`,
            );
          }
        }
      });

      for (const id of servicesById.keys()) {
        if (!seenVerifServiceIds.has(id)) {
          errors.push(`verification.services is missing service '${id}'`);
        }
      }
    }

    if (obj.verified === true) {
      let hasAnyInterval = false;
      for (const [id, svc] of servicesById.entries()) {
        const hasInterval = svc.intervalKm !== null || svc.intervalMonths !== null;
        if (hasInterval) {
          hasAnyInterval = true;
          const result = resultByServiceId.get(id);
          if (result !== "confirmed" && result !== "corrected") {
            errors.push(`'verified' is true but service '${id}' was not checked against evidence`);
          }
        }
      }
      if (!hasAnyInterval) {
        errors.push("'verified' is true but no service has an interval");
      }
    }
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
