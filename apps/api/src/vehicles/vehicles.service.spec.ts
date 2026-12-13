import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Prisma, type Vehicle } from "@prisma/client";
import type { VehicleLookupResult } from "@cmt/shared";
import { PlateLookupService } from "../integrations/plate-lookup.service";
import { PrismaService } from "../prisma/prisma.service";
import { VehiclesService } from "./vehicles.service";

const USER_ID = "00000000-0000-0000-0000-000000000001";
const VEHICLE_ID = "00000000-0000-0000-0000-000000000101";

const lookupResult: VehicleLookupResult = {
  plate: "1234567",
  make: "Toyota",
  model: "Corolla",
  year: 2022,
  vehicleType: "CAR",
  fuelType: "HYBRID",
  testValidUntil: null,
};

const vehicle: Vehicle = {
  id: VEHICLE_ID,
  userId: USER_ID,
  plate: lookupResult.plate,
  make: lookupResult.make,
  model: lookupResult.model,
  year: lookupResult.year,
  vehicleType: lookupResult.vehicleType,
  fuelType: lookupResult.fuelType,
  currentKm: 85000,
  kmUpdatedAt: new Date("2026-01-02T00:00:00Z"),
  lastServiceKm: null,
  lastServiceDate: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
};

describe("VehiclesService", () => {
  let service: VehiclesService;
  const prismaMock = {
    vehicle: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  const plateLookupMock = { lookup: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    plateLookupMock.lookup.mockResolvedValue(lookupResult);

    const moduleRef = await Test.createTestingModule({
      providers: [
        VehiclesService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: PlateLookupService, useValue: plateLookupMock },
      ],
    }).compile();
    service = moduleRef.get(VehiclesService);
  });

  it("creates a vehicle using registry details and the authenticated owner", async () => {
    prismaMock.vehicle.create.mockResolvedValue(vehicle);

    const result = await service.create(USER_ID, { plate: "1234567", currentKm: 85000 });

    expect(plateLookupMock.lookup).toHaveBeenCalledWith("1234567");
    expect(prismaMock.vehicle.create).toHaveBeenCalledWith({
      data: {
        userId: USER_ID,
        plate: "1234567",
        make: "Toyota",
        model: "Corolla",
        year: 2022,
        vehicleType: "CAR",
        fuelType: "HYBRID",
        currentKm: 85000,
        kmUpdatedAt: expect.any(Date),
      },
    });
    expect(result).not.toHaveProperty("userId");
    expect(result.make).toBe("Toyota");
  });

  it("converts a duplicate plate constraint into 409 Conflict", async () => {
    prismaMock.vehicle.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );

    await expect(service.create(USER_ID, { plate: "1234567", currentKm: 85000 })).rejects.toThrow(
      ConflictException,
    );
  });

  it("lists only the requested user's vehicles, newest first", async () => {
    prismaMock.vehicle.findMany.mockResolvedValue([vehicle]);

    await expect(service.list(USER_ID)).resolves.toHaveLength(1);
    expect(prismaMock.vehicle.findMany).toHaveBeenCalledWith({
      where: { userId: USER_ID },
      orderBy: { createdAt: "desc" },
    });
  });

  it("returns null when the vehicle does not belong to the requested user", async () => {
    prismaMock.vehicle.findFirst.mockResolvedValue(null);

    await expect(service.findOne(VEHICLE_ID, USER_ID)).resolves.toBeNull();
    expect(prismaMock.vehicle.findFirst).toHaveBeenCalledWith({
      where: { id: VEHICLE_ID, userId: USER_ID },
    });
  });

  it("allows correcting mileage downward and scopes the update by owner", async () => {
    prismaMock.vehicle.update.mockResolvedValue({ ...vehicle, currentKm: 80000 });

    await service.update(VEHICLE_ID, USER_ID, { currentKm: 80000 });

    expect(prismaMock.vehicle.update).toHaveBeenCalledWith({
      where: { id: VEHICLE_ID, userId: USER_ID },
      data: { currentKm: 80000, kmUpdatedAt: expect.any(Date) },
    });
  });

  it("rejects an update with no supported fields", async () => {
    await expect(service.update(VEHICLE_ID, USER_ID, {})).rejects.toThrow(BadRequestException);
    expect(prismaMock.vehicle.update).not.toHaveBeenCalled();
  });

  it("returns 404 when an update targets a missing vehicle", async () => {
    prismaMock.vehicle.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Record not found", {
        code: "P2025",
        clientVersion: "test",
      }),
    );

    await expect(service.update(VEHICLE_ID, USER_ID, { currentKm: 80000 })).rejects.toThrow(
      NotFoundException,
    );
  });

  it("returns 404 when deletion affects no vehicle owned by the user", async () => {
    prismaMock.vehicle.deleteMany.mockResolvedValue({ count: 0 });

    await expect(service.remove(VEHICLE_ID, USER_ID)).rejects.toThrow(NotFoundException);
    expect(prismaMock.vehicle.deleteMany).toHaveBeenCalledWith({
      where: { id: VEHICLE_ID, userId: USER_ID },
    });
  });
});
