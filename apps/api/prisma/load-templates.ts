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

export async function loadTemplates(
  prisma: PrismaClient,
  dirPath = getDefaultTemplatesDir(),
): Promise<{ filesCount: number; servicesCount: number }> {
  const results = validateAllTemplates(dirPath);
  const failed = results.filter((r) => r.errors.length > 0);

  if (results.length === 0) {
    throw new Error(`No template JSON files found in ${dirPath}`);
  }

  if (failed.length > 0) {
    const details = failed.map((f) => `${f.fileName}:\n  - ${f.errors.join("\n  - ")}`).join("\n");
    throw new Error(`Template validation failed:\n${details}`);
  }

  let servicesCount = 0;

  for (const result of results) {
    const file = result.data!;
    const vehicleType = file.vehicleType as VehicleType;
    const fuelType = file.engine.fuelType as FuelType;

    for (const svc of file.services) {
      const partsJson = svc.parts as unknown as Prisma.InputJsonValue;
      const costJson =
        svc.cost === null || svc.cost === undefined
          ? Prisma.JsonNull
          : (svc.cost as unknown as Prisma.InputJsonValue);

      const data = {
        registryMakes: file.registry.makes.map((m) => m.trim()),
        registryModels: file.registry.models.map((m) => m.trim()),
        vehicleType,
        name: svc.name,
        intervalKm: svc.intervalKm ?? null,
        intervalMonths: svc.intervalMonths ?? null,
        firstAtKm: svc.firstAtKm ?? null,
        actions: svc.actions,
        parts: partsJson,
        costMin: svc.costMin ?? null,
        costMax: svc.costMax ?? null,
        cost: costJson,
        sourcesCount: svc.sourcesCount,
        verified: file.verified,
        // Only the Hebrew user note is stored. `notes` in the file is research text for the
        // team (English, with source ids) and must not reach the screen.
        notes: svc.noteHe ?? null,
        source: formatSourceSummary(file, svc.sourceIds),
      };

      await prisma.serviceTemplate.upsert({
        where: {
          make_model_yearFrom_yearTo_fuelType_serviceKey: {
            make: file.make,
            model: file.model,
            yearFrom: file.yearFrom,
            yearTo: file.yearTo,
            fuelType,
            serviceKey: svc.id,
          },
        },
        update: data,
        create: {
          make: file.make,
          model: file.model,
          yearFrom: file.yearFrom,
          yearTo: file.yearTo,
          fuelType,
          serviceKey: svc.id,
          ...data,
        },
      });

      servicesCount += 1;
    }
  }

  return { filesCount: results.length, servicesCount };
}

if (require.main === module) {
  const prisma = new PrismaClient();
  loadTemplates(prisma)
    .then(({ filesCount, servicesCount }) => {
      console.log(`Loaded ${servicesCount} service templates from ${filesCount} vehicle files.`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
