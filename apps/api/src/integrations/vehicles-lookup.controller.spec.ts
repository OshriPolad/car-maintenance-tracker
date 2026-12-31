import { NotFoundException, type INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import { ThrottlerGuard } from "@nestjs/throttler";
import request from "supertest";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { JwtStrategy } from "../auth/jwt.strategy";
import { PrismaService } from "../prisma/prisma.service";
import { PlateLookupService } from "./plate-lookup.service";
import { VehiclesLookupController } from "./vehicles-lookup.controller";

const LOOKUP_L = {
  plate: "1234567",
  make: "קיה סלובקיה",
  model: "SPORTAGE",
  year: 2023,
  vehicleType: "CAR" as const,
  fuelType: "PETROL" as const,
  testValidUntil: null,
  engineCode: "G4NL",
};

const T16 = {
  make: "Kia",
  model: "Sportage 1.6T",
  registryMakes: ["קיה"],
  registryModels: ["SPORTAGE"],
  yearFrom: 2022,
  yearTo: 2026,
  fuelType: "PETROL" as const,
  registryEngineCodes: ["G4FP"],
  engineCodeRequired: false,
};

const T20 = {
  make: "Kia",
  model: "Sportage 2.0",
  registryMakes: ["קיה"],
  registryModels: ["SPORTAGE"],
  yearFrom: 2022,
  yearTo: 2024,
  fuelType: "PETROL" as const,
  registryEngineCodes: ["G4NL"],
  engineCodeRequired: true,
};

describe("VehiclesLookupController", () => {
  let controller: VehiclesLookupController;
  const mockLookup = jest.fn();
  const mockFindMany = jest.fn();
  const mockUpsert = jest.fn();

  beforeEach(async () => {
    jest.clearAllMocks();
    mockFindMany.mockResolvedValue([]);
    mockUpsert.mockResolvedValue({});

    const moduleRef = await Test.createTestingModule({
      controllers: [VehiclesLookupController],
      providers: [
        {
          provide: PlateLookupService,
          useValue: { lookup: mockLookup },
        },
        {
          provide: PrismaService,
          useValue: {
            serviceTemplate: { findMany: mockFindMany },
            modelRequest: { upsert: mockUpsert },
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = moduleRef.get(VehiclesLookupController);
  });

  it("delegates plate lookup to PlateLookupService", async () => {
    const expected = {
      plate: "22012602",
      make: "טויוטה צרפת",
      model: "YARIS",
      year: 2020,
      vehicleType: "CAR" as const,
      fuelType: "PETROL" as const,
      testValidUntil: "2027-06-27T00:00:00.000Z",
    };
    mockLookup.mockResolvedValueOnce(expected);

    const res = await controller.lookup("220-12-602");
    expect(res).toEqual({ ...expected, hasSchedule: false });
    expect(mockLookup).toHaveBeenCalledWith("220-12-602");
  });

  it("S1: returns hasSchedule: true and keeps every field of L unchanged", async () => {
    mockLookup.mockResolvedValueOnce(LOOKUP_L);
    mockFindMany.mockResolvedValueOnce([T16, T20]);

    const res = await controller.lookup("1234567");
    expect(res).toEqual({ ...LOOKUP_L, hasSchedule: true });
  });

  it("S2: returns hasSchedule: false when the engine code does not match", async () => {
    mockLookup.mockResolvedValueOnce({ ...LOOKUP_L, engineCode: "D4FE" });
    mockFindMany.mockResolvedValueOnce([T16, T20]);

    const res = await controller.lookup("1234567");
    expect(res.hasSchedule).toBe(false);
  });

  it("S3: returns hasSchedule: false when no templates exist", async () => {
    mockLookup.mockResolvedValueOnce(LOOKUP_L);
    mockFindMany.mockResolvedValueOnce([]);

    const res = await controller.lookup("1234567");
    expect(res.hasSchedule).toBe(false);
  });

  it("S4: queries templates filtered by the vehicle year", async () => {
    mockLookup.mockResolvedValueOnce(LOOKUP_L);
    mockFindMany.mockResolvedValueOnce([]);

    await controller.lookup("1234567");
    expect(mockFindMany).toHaveBeenCalledWith({
      where: { yearFrom: { lte: 2023 }, yearTo: { gte: 2023 } },
    });
  });

  it("S5: passes through NotFoundException without querying templates", async () => {
    const error = new NotFoundException("Vehicle not found");
    mockLookup.mockRejectedValueOnce(error);

    await expect(controller.lookup("1234567")).rejects.toBe(error);
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("R1: upserts modelRequest with lookup details and never stores the plate", async () => {
    mockLookup.mockResolvedValueOnce(LOOKUP_L);

    await controller.requestSchedule("1234567");

    expect(mockUpsert).toHaveBeenCalledWith({
      where: {
        make_model_year_engineCode: {
          make: "קיה סלובקיה",
          model: "SPORTAGE",
          year: 2023,
          engineCode: "G4NL",
        },
      },
      create: {
        make: "קיה סלובקיה",
        model: "SPORTAGE",
        year: 2023,
        engineCode: "G4NL",
        count: 1,
      },
      update: {
        count: { increment: 1 },
      },
    });
    const serialized = JSON.stringify(mockUpsert.mock.calls[0]);
    expect(serialized).not.toContain("plate");
    expect(serialized).not.toContain(LOOKUP_L.plate);
  });

  it("R2: uses an empty string for engineCode when lookup has no engineCode", async () => {
    mockLookup.mockResolvedValueOnce({
      plate: LOOKUP_L.plate,
      make: LOOKUP_L.make,
      model: LOOKUP_L.model,
      year: LOOKUP_L.year,
      vehicleType: LOOKUP_L.vehicleType,
      fuelType: LOOKUP_L.fuelType,
      testValidUntil: LOOKUP_L.testValidUntil,
    });

    await controller.requestSchedule("1234567");

    expect(mockUpsert).toHaveBeenCalledWith({
      where: {
        make_model_year_engineCode: {
          make: "קיה סלובקיה",
          model: "SPORTAGE",
          year: 2023,
          engineCode: "",
        },
      },
      create: {
        make: "קיה סלובקיה",
        model: "SPORTAGE",
        year: 2023,
        engineCode: "",
        count: 1,
      },
      update: {
        count: { increment: 1 },
      },
    });
  });

  it("returns 401 when no bearer token is provided", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PassportModule],
      controllers: [VehiclesLookupController],
      providers: [
        JwtStrategy,
        { provide: PlateLookupService, useValue: { lookup: mockLookup } },
        {
          provide: PrismaService,
          useValue: {
            serviceTemplate: { findMany: mockFindMany },
            modelRequest: { upsert: mockUpsert },
          },
        },
        { provide: ConfigService, useValue: { getOrThrow: () => "test-secret" } },
      ],
    })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    const app: INestApplication = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    await app.init();

    await request(app.getHttpServer()).get("/api/vehicles/lookup/22012602").expect(401);
    expect(mockLookup).not.toHaveBeenCalled();

    await app.close();
  });
});
