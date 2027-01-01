import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import type { VehicleLookupResult } from "@cmt/shared";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { type DataGovVehicleRecord, mapDataGovRecord, normalizePlate } from "./data-gov-mapper";

const DATA_GOV_ENDPOINT = "https://data.gov.il/api/3/action/datastore_search";
const CARS_RESOURCE_ID = "053cea08-09bc-40ec-8f7a-156f0677aff3";
const MOTORCYCLES_RESOURCE_ID = "bf9df4e2-d90d-4c0a-a400-19e15af8e95f";
const REQUEST_TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// 2: the cached lookup result gained the registry engine code.
// 3: the cached lookup result gained the registry model code.
const CACHE_SCHEMA_VERSION = 3;

interface DataGovSearchResponse {
  success?: boolean;
  result?: {
    records?: DataGovVehicleRecord[];
  };
}

@Injectable()
export class PlateLookupService {
  private readonly logger = new Logger(PlateLookupService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * `maxAgeMs` asks for a result no older than that: a cached row fetched earlier is refreshed
   * from the registry. The reminders job uses it so a renewed annual test is seen within a day.
   */
  async lookup(
    rawPlate: string,
    options: { maxAgeMs?: number } = {},
  ): Promise<VehicleLookupResult> {
    const plate = normalizePlate(rawPlate);

    if (plate.length < 5 || plate.length > 9) {
      throw new BadRequestException("Invalid license plate number");
    }

    const now = new Date();
    const cachedRow = await this.prisma.plateLookupCache.findUnique({
      where: { plate },
    });

    // A row written by an older payload shape is treated as absent.
    const cachedResult =
      cachedRow && cachedRow.schemaVersion === CACHE_SCHEMA_VERSION
        ? this.extractCachedResult(cachedRow.payload)
        : null;
    const freshEnough =
      options.maxAgeMs === undefined ||
      (cachedRow !== null && now.getTime() - cachedRow.fetchedAt.getTime() <= options.maxAgeMs);
    if (cachedRow && cachedResult && cachedRow.expiresAt > now && freshEnough) {
      // Plates are personal data: keep them out of the logs.
      this.logger.debug("Plate lookup cache hit");
      return cachedResult;
    }

    this.logger.debug("Plate lookup cache miss; querying data.gov.il");

    try {
      const carRecord = await this.queryDataset(CARS_RESOURCE_ID, plate);
      if (carRecord) {
        const mapped = mapDataGovRecord(carRecord, "CAR", plate);
        await this.saveToCache(plate, mapped, now);
        return mapped;
      }

      const motorcycleRecord = await this.queryDataset(MOTORCYCLES_RESOURCE_ID, plate);
      if (motorcycleRecord) {
        const mapped = mapDataGovRecord(motorcycleRecord, "MOTORCYCLE", plate);
        await this.saveToCache(plate, mapped, now);
        return mapped;
      }

      throw new NotFoundException(`Vehicle with plate ${plate} was not found`);
    } catch (error) {
      if (error instanceof BadGatewayException && cachedResult) {
        this.logger.warn(
          `data.gov.il failed; returning stale cached result from ${cachedRow?.fetchedAt.toISOString() ?? "unknown date"}`,
        );
        return cachedResult;
      }
      throw error;
    }
  }

  private extractCachedResult(payload: Prisma.JsonValue | undefined): VehicleLookupResult | null {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }
    const candidate = payload as unknown as VehicleLookupResult;
    if (!candidate.plate || !candidate.make || !candidate.model) {
      return null;
    }
    return candidate;
  }

  private async saveToCache(plate: string, result: VehicleLookupResult, now: Date): Promise<void> {
    const expiresAt = new Date(now.getTime() + CACHE_TTL_MS);
    await this.prisma.plateLookupCache.upsert({
      where: { plate },
      create: {
        plate,
        payload: result as unknown as Prisma.InputJsonValue,
        schemaVersion: CACHE_SCHEMA_VERSION,
        fetchedAt: now,
        expiresAt,
      },
      update: {
        payload: result as unknown as Prisma.InputJsonValue,
        schemaVersion: CACHE_SCHEMA_VERSION,
        fetchedAt: now,
        expiresAt,
      },
    });
  }

  private async queryDataset(
    resourceId: string,
    plate: string,
  ): Promise<DataGovVehicleRecord | null> {
    const url = new URL(DATA_GOV_ENDPOINT);
    url.searchParams.set("resource_id", resourceId);
    url.searchParams.set("filters", JSON.stringify({ mispar_rechev: Number(plate) }));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url.toString(), {
        method: "GET",
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        throw new BadGatewayException(`data.gov.il responded with status ${response.status}`);
      }

      const data = (await response.json()) as DataGovSearchResponse;
      if (!data.success || !Array.isArray(data.result?.records)) {
        throw new BadGatewayException("Unexpected response format from data.gov.il");
      }

      return data.result.records[0] ?? null;
    } catch (error) {
      if (
        error instanceof BadGatewayException ||
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      throw new BadGatewayException("Failed to fetch vehicle data from data.gov.il");
    } finally {
      clearTimeout(timer);
    }
  }
}
