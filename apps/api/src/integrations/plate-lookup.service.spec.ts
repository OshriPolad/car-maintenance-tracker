import { BadGatewayException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PrismaService } from "../prisma/prisma.service";
import carFixture from "./__fixtures__/car-response.json";
import motorcycleFixture from "./__fixtures__/motorcycle-response.json";
import { PlateLookupService } from "./plate-lookup.service";

describe("PlateLookupService", () => {
  let service: PlateLookupService;
  const originalFetch = global.fetch;

  const cacheStore = new Map<
    string,
    {
      plate: string;
      payload: unknown;
      schemaVersion: number;
      fetchedAt: Date;
      expiresAt: Date;
    }
  >();

  const prismaMock = {
    plateLookupCache: {
      findUnique: jest.fn(({ where }: { where: { plate: string } }) =>
        Promise.resolve(cacheStore.get(where.plate) ?? null),
      ),
      upsert: jest.fn(
        ({
          where,
          create,
          update,
        }: {
          where: { plate: string };
          create: {
            plate: string;
            payload: unknown;
            schemaVersion: number;
            fetchedAt: Date;
            expiresAt: Date;
          };
          update: {
            payload: unknown;
            schemaVersion: number;
            fetchedAt: Date;
            expiresAt: Date;
          };
        }) => {
          const existing = cacheStore.get(where.plate);
          const next = existing ? { ...existing, ...update } : { ...create };
          cacheStore.set(where.plate, next);
          return Promise.resolve(next);
        },
      ),
    },
  };

  beforeEach(async () => {
    cacheStore.clear();
    jest.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [PlateLookupService, { provide: PrismaService, useValue: prismaMock }],
    }).compile();

    service = moduleRef.get(PlateLookupService);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("fetches car data on cache miss, caches it, and serves from cache on second lookup", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue(carFixture),
    } as unknown as Response);

    const first = await service.lookup("220-12-602");
    expect(first).toEqual({
      plate: "22012602",
      make: "טויוטה צרפת",
      model: "YARIS",
      year: 2020,
      vehicleType: "CAR",
      fuelType: "PETROL",
      testValidUntil: "2027-06-27T00:00:00.000Z",
      engineCode: "2NR",
      modelCode: "NSP131L-CHXNBW",
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);

    const second = await service.lookup("22012602");
    expect(second).toEqual(first);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("falls back to motorcycles dataset when not found in cars dataset", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ success: true, result: { records: [] } }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue(motorcycleFixture),
      } as unknown as Response);

    const result = await service.lookup("57208104");
    expect(result).toEqual({
      plate: "57208104",
      make: "אס ווי אמ טאיו",
      model: "TL",
      year: 2026,
      vehicleType: "MOTORCYCLE",
      fuelType: "PETROL",
      testValidUntil: null,
      modelCode: "TL",
    });
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("refreshes from data.gov.il when cached entry is expired", async () => {
    const expiredDate = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    cacheStore.set("22012602", {
      plate: "22012602",
      payload: {
        plate: "22012602",
        make: "Old Make",
        model: "Old Model",
        year: 2019,
        vehicleType: "CAR",
        fuelType: "PETROL",
        testValidUntil: null,
      },
      schemaVersion: 3,
      fetchedAt: expiredDate,
      expiresAt: new Date(Date.now() - 1000),
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue(carFixture),
    } as unknown as Response);

    const result = await service.lookup("22012602");
    expect(result.make).toBe("טויוטה צרפת");
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("ignores a cached entry written with a different schema version", async () => {
    cacheStore.set("22012602", {
      plate: "22012602",
      payload: {
        plate: "22012602",
        make: "Old Make",
        model: "Old Model",
        year: 2019,
        vehicleType: "CAR",
        fuelType: "PETROL",
      },
      schemaVersion: 0,
      fetchedAt: new Date(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue(carFixture),
    } as unknown as Response);

    const result = await service.lookup("22012602");
    expect(result.make).toBe("טויוטה צרפת");
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("returns stale cached result when data.gov.il fails and an old entry exists", async () => {
    const stalePayload = {
      plate: "22012602",
      make: "טויוטה צרפת",
      model: "YARIS",
      year: 2020,
      vehicleType: "CAR",
      fuelType: "PETROL",
      testValidUntil: "2027-06-27T00:00:00.000Z",
    };
    cacheStore.set("22012602", {
      plate: "22012602",
      payload: stalePayload,
      schemaVersion: 3,
      fetchedAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
      expiresAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    });

    global.fetch = jest.fn().mockRejectedValue(new Error("network down"));

    const result = await service.lookup("22012602");
    expect(result).toEqual(stalePayload);
  });

  it("does not cache NotFoundException and throws NotFoundException when absent in both datasets", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({ success: true, result: { records: [] } }),
    } as unknown as Response);

    await expect(service.lookup("9999999")).rejects.toThrow(NotFoundException);
    expect(cacheStore.has("9999999")).toBe(false);
  });

  it("throws BadGatewayException when data.gov.il fails and no cached entry exists", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("network down"));

    await expect(service.lookup("22012602")).rejects.toThrow(BadGatewayException);
  });
});
