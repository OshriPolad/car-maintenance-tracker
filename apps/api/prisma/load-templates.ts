import { FuelType, Prisma, PrismaClient, VehicleType } from "@prisma/client";
import {
  getDefaultTemplatesDir,
  RawTemplateFile,
  validateAllTemplates,
} from "./validate-templates";

function formatSourceSummary(file: RawTemplateFile, sourceIds: string[]): string {
  const byId = new Map(file.sources.map((s) => [s.id, s]));
  const titles = sourceIds.map((id) => byId.get(id)?.title?.trim() || id).filter(Boolean);

  if (titles.length > 0) {
    return titles.join(" | ");
  }
  return file.status;
}

export interface LoadTemplatesResult {
  filesCount: number;
  servicesCount: number;
  created: number;
  updated: number;
  deleted: number;
  unchanged: number;
}

type TemplateKey = Pick<
  Prisma.ServiceTemplateCreateManyInput,
  "make" | "model" | "yearFrom" | "yearTo" | "fuelType" | "serviceKey"
>;

type TemplateData = Pick<
  Prisma.ServiceTemplateCreateManyInput,
  | "registryMakes"
  | "registryModels"
  | "registryEngineCodes"
  | "engineCodeRequired"
  | "registryModelCodes"
  | "registryStrictModels"
  | "registryStrictYears"
  | "vehicleType"
  | "name"
  | "intervalKm"
  | "intervalMonths"
  | "firstAtKm"
  | "actions"
  | "parts"
  | "costMin"
  | "costMax"
  | "cost"
  | "sourcesCount"
  | "verified"
  | "notes"
  | "source"
>;

type DesiredTemplate = TemplateKey & TemplateData;

const DATA_FIELDS = [
  "registryMakes",
  "registryModels",
  "registryEngineCodes",
  "engineCodeRequired",
  "registryModelCodes",
  "registryStrictModels",
  "registryStrictYears",
  "vehicleType",
  "name",
  "intervalKm",
  "intervalMonths",
  "firstAtKm",
  "actions",
  "parts",
  "costMin",
  "costMax",
  "cost",
  "sourcesCount",
  "verified",
  "notes",
  "source",
] as const satisfies readonly (keyof TemplateData)[];

function templateKey(row: TemplateKey): string {
  return [row.make, row.model, row.yearFrom, row.yearTo, row.fuelType, row.serviceKey].join("|");
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? null : stableValue(item)));
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, item]) => [key, stableValue(item)]);
    return Object.fromEntries(entries);
  }
  return value;
}

function stableStringify(value: unknown): string {
  return JSON.stringify(stableValue(value));
}

function equalStringArrays(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function equalJson(left: unknown, right: unknown): boolean {
  const normalizeNull = (value: unknown) =>
    value === null || value === undefined || value === Prisma.JsonNull || value === Prisma.DbNull
      ? null
      : value;

  return stableStringify(normalizeNull(left)) === stableStringify(normalizeNull(right));
}

function dataIsEqual(
  existing: TemplateKey & Record<keyof TemplateData, unknown>,
  desired: DesiredTemplate,
): boolean {
  return DATA_FIELDS.every((field) => {
    const left = existing[field];
    const right = desired[field];

    if (
      field === "registryMakes" ||
      field === "registryModels" ||
      field === "registryEngineCodes" ||
      field === "registryModelCodes" ||
      field === "registryStrictModels" ||
      field === "actions"
    ) {
      return equalStringArrays(left as string[], right as string[]);
    }
    if (field === "registryStrictYears") {
      const a = left as number[];
      const b = right as number[];
      return a.length === b.length && a.every((value, index) => value === b[index]);
    }
    if (field === "parts" || field === "cost") {
      return equalJson(left, right);
    }
    return left === right;
  });
}

function templateData(row: DesiredTemplate): TemplateData {
  return {
    registryMakes: row.registryMakes,
    registryModels: row.registryModels,
    registryEngineCodes: row.registryEngineCodes,
    engineCodeRequired: row.engineCodeRequired,
    registryModelCodes: row.registryModelCodes,
    registryStrictModels: row.registryStrictModels,
    registryStrictYears: row.registryStrictYears,
    vehicleType: row.vehicleType,
    name: row.name,
    intervalKm: row.intervalKm,
    intervalMonths: row.intervalMonths,
    firstAtKm: row.firstAtKm,
    actions: row.actions,
    parts: row.parts,
    costMin: row.costMin,
    costMax: row.costMax,
    cost: row.cost,
    sourcesCount: row.sourcesCount,
    verified: row.verified,
    notes: row.notes,
    source: row.source,
  };
}

export async function loadTemplates(
  prisma: PrismaClient,
  dirPath = getDefaultTemplatesDir(),
): Promise<LoadTemplatesResult> {
  const results = validateAllTemplates(dirPath);
  const failed = results.filter((r) => r.errors.length > 0);

  if (results.length === 0) {
    throw new Error(`No template JSON files found in ${dirPath}`);
  }

  if (failed.length > 0) {
    const details = failed.map((f) => `${f.fileName}:\n  - ${f.errors.join("\n  - ")}`).join("\n");
    throw new Error(`Template validation failed:\n${details}`);
  }

  const desired: DesiredTemplate[] = [];
  const desiredKeys = new Set<string>();

  for (const result of results) {
    const file = result.data!;
    const vehicleType = file.vehicleType as VehicleType;
    const fuelType = file.engine.fuelType as FuelType;

    for (const svc of file.services) {
      const row: DesiredTemplate = {
        make: file.make,
        model: file.model,
        yearFrom: file.yearFrom,
        yearTo: file.yearTo,
        fuelType,
        serviceKey: svc.id,
        registryMakes: file.registry.makes.map((m) => m.trim()),
        registryModels: file.registry.models.map((m) => m.trim()),
        registryEngineCodes: (file.registry.engineCodes ?? []).map((c) => c.trim().toUpperCase()),
        engineCodeRequired: file.registry.engineCodeRequired === true,
        registryModelCodes: (file.registry.modelCodes ?? []).map((c) => c.trim().toUpperCase()),
        registryStrictModels: (file.registry.strictModels ?? []).map((m) => m.trim()),
        registryStrictYears: [...(file.registry.strictYears ?? [])].sort((a, b) => a - b),
        vehicleType,
        name: svc.name,
        intervalKm: svc.intervalKm ?? null,
        intervalMonths: svc.intervalMonths ?? null,
        firstAtKm: svc.firstAtKm ?? null,
        actions: svc.actions,
        parts: svc.parts as unknown as Prisma.InputJsonValue,
        costMin: svc.costMin ?? null,
        costMax: svc.costMax ?? null,
        cost:
          svc.cost === null || svc.cost === undefined
            ? Prisma.JsonNull
            : (svc.cost as unknown as Prisma.InputJsonValue),
        sourcesCount: svc.sourcesCount,
        verified: file.verified,
        // Only the Hebrew user note is stored; the research notes are not shown in the app.
        notes: svc.noteHe ?? null,
        source: formatSourceSummary(file, svc.sourceIds),
      };

      const key = templateKey(row);
      if (desiredKeys.has(key)) {
        throw new Error(`Duplicate service template key: ${key}`);
      }
      desiredKeys.add(key);
      desired.push(row);
    }
  }

  const existing = await prisma.serviceTemplate.findMany();
  const existingByKey = new Map(existing.map((row) => [templateKey(row), row]));
  const desiredByKey = new Set(desired.map(templateKey));
  const toCreate: DesiredTemplate[] = [];
  const toUpdate: Array<{ row: (typeof existing)[number]; data: TemplateData }> = [];
  let unchanged = 0;

  for (const row of desired) {
    const existingRow = existingByKey.get(templateKey(row));
    if (!existingRow) {
      toCreate.push(row);
      continue;
    }

    if (dataIsEqual(existingRow, row)) {
      unchanged += 1;
      continue;
    }

    toUpdate.push({ row: existingRow, data: templateData(row) });
  }

  const toDelete = existing.filter((row) => !desiredByKey.has(templateKey(row)));
  if (existing.length > 0 && toDelete.length > existing.length / 2) {
    throw new Error(
      `Refusing to delete ${toDelete.length} of ${existing.length} service templates`,
    );
  }

  if (toCreate.length > 0 || toUpdate.length > 0 || toDelete.length > 0) {
    const operations: Prisma.PrismaPromise<unknown>[] = [];
    if (toDelete.length > 0) {
      operations.push(
        prisma.serviceTemplate.deleteMany({
          where: { id: { in: toDelete.map((row) => row.id) } },
        }),
      );
    }
    if (toCreate.length > 0) {
      operations.push(prisma.serviceTemplate.createMany({ data: toCreate }));
    }
    for (const { row, data } of toUpdate) {
      operations.push(prisma.serviceTemplate.update({ where: { id: row.id }, data }));
    }
    await prisma.$transaction(operations);
  }

  return {
    filesCount: results.length,
    servicesCount: desired.length,
    created: toCreate.length,
    updated: toUpdate.length,
    deleted: toDelete.length,
    unchanged,
  };
}

if (require.main === module) {
  const prisma = new PrismaClient();
  loadTemplates(prisma)
    .then(({ filesCount, servicesCount, created, updated, deleted, unchanged }) => {
      console.log(
        `Loaded ${servicesCount} service templates from ${filesCount} vehicle files: ${created} created, ${updated} updated, ${deleted} deleted, ${unchanged} unchanged.`,
      );
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
