import type { Vehicle } from "@prisma/client";
import type { PlateLookupService } from "../integrations/plate-lookup.service";
import type { PrismaService } from "../prisma/prisma.service";
import { VehicleServicesService } from "./vehicle-services.service";

const vehicle: Vehicle = {
  id: "vehicle-1",
  userId: "user-1",
  plate: "1234567",
  make: "קיה סלובקיה",
  model: "SPORTAGE",
  year: 2023,
  vehicleType: "CAR",
  fuelType: "PETROL",
  engineCode: null,
  currentKm: 40000,
  kmUpdatedAt: new Date("2026-01-01T00:00:00Z"),
  lastServiceKm: null,
  lastServiceDate: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

type WithEngineCode = { withEngineCode(v: Vehicle): Promise<Vehicle> };

function build(lookup: jest.Mock | null) {
  const update = jest.fn(({ data }: { data: { engineCode: string } }) =>
    Promise.resolve({ ...vehicle, engineCode: data.engineCode }),
  );
  const prisma = { vehicle: { update } } as unknown as PrismaService;
  const plateLookup = lookup ? ({ lookup } as unknown as PlateLookupService) : undefined;
  const service = new VehicleServicesService(prisma, plateLookup) as unknown as WithEngineCode;
  return { service, update };
}

describe("VehicleServicesService engine code fill", () => {
  it("stores the registry engine code on a vehicle that has none", async () => {
    const lookup = jest.fn().mockResolvedValue({ engineCode: "G4NL" });
    const { service, update } = build(lookup);

    const result = await service.withEngineCode(vehicle);

    expect(lookup).toHaveBeenCalledWith("1234567");
    expect(update).toHaveBeenCalledWith({
      where: { id: "vehicle-1" },
      data: { engineCode: "G4NL" },
    });
    expect(result.engineCode).toBe("G4NL");
  });

  it("does not look up a vehicle that already has an engine code", async () => {
    const lookup = jest.fn();
    const { service, update } = build(lookup);

    const result = await service.withEngineCode({ ...vehicle, engineCode: "G4FP" });

    expect(lookup).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(result.engineCode).toBe("G4FP");
  });

  it("leaves the vehicle unchanged when the registry has no engine code", async () => {
    const { service, update } = build(jest.fn().mockResolvedValue({}));

    expect(await service.withEngineCode(vehicle)).toBe(vehicle);
    expect(update).not.toHaveBeenCalled();
  });

  it("leaves the vehicle unchanged when the lookup fails", async () => {
    const { service, update } = build(jest.fn().mockRejectedValue(new Error("registry down")));

    expect(await service.withEngineCode(vehicle)).toBe(vehicle);
    expect(update).not.toHaveBeenCalled();
  });

  it("does nothing without a registry client", async () => {
    const { service, update } = build(null);

    expect(await service.withEngineCode(vehicle)).toBe(vehicle);
    expect(update).not.toHaveBeenCalled();
  });
});
