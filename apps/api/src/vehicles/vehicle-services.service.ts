import { BadRequestException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import type { ServiceRecord, ServiceTemplate as TemplateRow, Vehicle } from "@prisma/client";
import {
  findTemplatesForVehicle,
  getNextServices,
  type NextServicesResponse,
  type ServiceCostBreakdown,
  type ServicePart,
  type ServiceRecord as EngineServiceRecord,
  type ServiceTemplateItem,
} from "@cmt/shared";
import { PlateLookupService } from "../integrations/plate-lookup.service";
import { PrismaService } from "../prisma/prisma.service";
import { CreateServiceRecordsDto } from "./dto/create-service-records.dto";
import { assertNotInFuture, dateOnlyToDate, dateToDateOnly } from "./dto/last-service.validators";
import { ServiceRecordResponseDto } from "./dto/service-record-response.dto";

/**
 * Next services and the service log of one vehicle.
 *
 * Security: every method first loads the vehicle with BOTH its id and the logged-in user's id.
 * A service record is reached only through its vehicle, so a record id alone is never trusted.
 * The calculation itself lives in the shared engine; this class only loads and maps data.
 */
@Injectable()
export class VehicleServicesService {
  constructor(
    private readonly prisma: PrismaService,
    // Optional so unit tests can build the service without the registry client.
    @Optional() private readonly plateLookup?: PlateLookupService,
  ) {}

  async getNextServices(vehicleId: string, userId: string): Promise<NextServicesResponse> {
    const vehicle = await this.getOwnedVehicle(vehicleId, userId);
    return this.getNextServicesForVehicle(vehicle);
  }

  /**
   * The same calculation for a vehicle row that the caller already loaded.
   * INTERNAL USE ONLY (the daily reminders job): it does NOT check who owns the vehicle, so it
   * must never be called with a vehicle id that came from a request.
   */
  async getNextServicesForVehicle(
    vehicle: Vehicle,
    now: Date = new Date(),
  ): Promise<NextServicesResponse> {
    const templates = await this.findTemplates(vehicle);

    if (templates.length === 0) {
      return { match: "no-template", templateName: null, scheduled: [], askGarage: [] };
    }

    const records = await this.prisma.serviceRecord.findMany({ where: { vehicleId: vehicle.id } });
    const history: EngineServiceRecord[] = records.map((record) => ({
      serviceKey: record.serviceKey,
      date: record.date.toISOString(),
      km: record.km,
    }));

    const result = getNextServices(
      {
        currentKm: vehicle.currentKm,
        lastServiceKm: vehicle.lastServiceKm,
        lastServiceDate: vehicle.lastServiceDate ? dateToDateOnly(vehicle.lastServiceDate) : null,
      },
      templates.map(toTemplateItem),
      history,
      { now },
    );

    const first = templates[0];
    return {
      match: "matched",
      templateName: `${first.make} ${first.model} (${first.yearFrom}-${first.yearTo})`,
      scheduled: result.scheduled,
      askGarage: result.askGarage,
    };
  }

  async createRecords(
    vehicleId: string,
    userId: string,
    dto: CreateServiceRecordsDto,
  ): Promise<ServiceRecordResponseDto[]> {
    assertNotInFuture(dto.date, "date");

    const vehicle = await this.getOwnedVehicle(vehicleId, userId);
    const templates = await this.findTemplates(vehicle);
    const knownKeys = new Set(templates.map((template) => template.serviceKey));
    const unknownKeys = dto.serviceKeys.filter((key) => !knownKeys.has(key));
    if (unknownKeys.length > 0) {
      throw new BadRequestException(
        "serviceKeys contains a service that is not in this vehicle's schedule",
      );
    }

    const date = dateOnlyToDate(dto.date);

    // One transaction: all the rows of the visit are saved, or none.
    const created = await this.prisma.$transaction(async (tx) => {
      const rows: ServiceRecord[] = [];
      for (const [index, serviceKey] of dto.serviceKeys.entries()) {
        rows.push(
          await tx.serviceRecord.create({
            data: {
              vehicleId: vehicle.id,
              serviceKey,
              date,
              km: dto.km,
              // The cost and notes describe the whole visit: keep them on the first row only,
              // so the expenses total is not counted once per service.
              cost: index === 0 ? (dto.cost ?? null) : null,
              notes: index === 0 ? (dto.notes ?? null) : null,
            },
          }),
        );
      }

      if (dto.km > vehicle.currentKm) {
        await tx.vehicle.update({
          where: { id: vehicle.id, userId },
          data: { currentKm: dto.km, kmUpdatedAt: new Date() },
        });
      }

      return rows;
    });

    return created.map(ServiceRecordResponseDto.fromRecord);
  }

  async listRecords(vehicleId: string, userId: string): Promise<ServiceRecordResponseDto[]> {
    const vehicle = await this.getOwnedVehicle(vehicleId, userId);
    const records = await this.prisma.serviceRecord.findMany({
      where: { vehicleId: vehicle.id },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });
    return records.map(ServiceRecordResponseDto.fromRecord);
  }

  async removeRecord(vehicleId: string, userId: string, recordId: string): Promise<void> {
    const vehicle = await this.getOwnedVehicle(vehicleId, userId);
    const result = await this.prisma.serviceRecord.deleteMany({
      where: { id: recordId, vehicleId: vehicle.id },
    });
    if (result.count === 0) {
      throw new NotFoundException("Service record not found");
    }
  }

  /** 404 for a vehicle that does not exist AND for another user's vehicle (no difference shown). */
  private async getOwnedVehicle(vehicleId: string, userId: string): Promise<Vehicle> {
    const vehicle = await this.prisma.vehicle.findFirst({ where: { id: vehicleId, userId } });
    if (!vehicle) {
      throw new NotFoundException("Vehicle not found");
    }
    return vehicle;
  }

  /**
   * Vehicles added before the engine code or the model code was stored have none. Fill them in
   * from the registry the first time the schedule is asked for, so the engine and model-code
   * rules can apply to them too. The lookup is cached, and any failure leaves the vehicle as
   * it is.
   */
  private async withRegistryCodes(vehicle: Vehicle): Promise<Vehicle> {
    if ((vehicle.engineCode && vehicle.modelCode) || !this.plateLookup) return vehicle;
    try {
      const lookup = await this.plateLookup.lookup(vehicle.plate);
      const data: { engineCode?: string; modelCode?: string } = {};
      if (!vehicle.engineCode && lookup.engineCode) data.engineCode = lookup.engineCode;
      if (!vehicle.modelCode && lookup.modelCode) data.modelCode = lookup.modelCode;
      if (Object.keys(data).length === 0) return vehicle;
      return await this.prisma.vehicle.update({ where: { id: vehicle.id }, data });
    } catch {
      return vehicle;
    }
  }

  /**
   * The schedule rows of the one vehicle file that matches this vehicle. The matching rules
   * (registry names, year range, hybrid rule, engine code) live in the shared engine.
   */
  private async findTemplates(storedVehicle: Vehicle): Promise<TemplateRow[]> {
    const vehicle = await this.withRegistryCodes(storedVehicle);
    const candidates = await this.prisma.serviceTemplate.findMany({
      where: { yearFrom: { lte: vehicle.year }, yearTo: { gte: vehicle.year } },
      orderBy: [{ make: "asc" }, { model: "asc" }, { yearFrom: "asc" }, { serviceKey: "asc" }],
    });
    const matched = findTemplatesForVehicle(
      {
        make: vehicle.make,
        model: vehicle.model,
        year: vehicle.year,
        fuelType: vehicle.fuelType,
        engineCode: vehicle.engineCode,
        modelCode: vehicle.modelCode,
      },
      candidates,
    );
    if (matched.length === 0) return [];

    // Rows of one vehicle file share make, model, years and fuel. If more than one file ever
    // matched, mixing their rows would duplicate services, so keep the first file only.
    const fileKey = (row: TemplateRow) =>
      [row.make, row.model, row.yearFrom, row.yearTo, row.fuelType].join("|");
    const firstFile = fileKey(matched[0]);
    return matched.filter((row) => fileKey(row) === firstFile);
  }
}

function toTemplateItem(row: TemplateRow): ServiceTemplateItem {
  return {
    id: row.serviceKey,
    name: row.name,
    intervalKm: row.intervalKm,
    intervalMonths: row.intervalMonths,
    firstAtKm: row.firstAtKm,
    actions: row.actions,
    parts: row.parts as unknown as ServicePart[],
    costMin: row.costMin,
    costMax: row.costMax,
    cost: row.cost as unknown as ServiceCostBreakdown | null,
    sourcesCount: row.sourcesCount,
    verified: row.verified,
    notes: row.notes,
  };
}
