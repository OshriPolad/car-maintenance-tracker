import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import { Prisma, type Vehicle } from "@prisma/client";
import type { VehicleLookupResult } from "@cmt/shared";
import request from "supertest";
import type { JwtPayload } from "../auth/auth.service";
import { JwtStrategy } from "../auth/jwt.strategy";
import { PlateLookupService } from "../integrations/plate-lookup.service";
import { PrismaService } from "../prisma/prisma.service";
import { VehiclesController } from "./vehicles.controller";
import { VehicleResponseDto } from "./dto/vehicle-response.dto";
import { VehiclesService } from "./vehicles.service";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";

const ACCESS_SECRET = "test-access-secret";
const USER_A = "00000000-0000-0000-0000-000000000001";
const USER_B = "00000000-0000-0000-0000-000000000002";
const VEHICLE_A = "00000000-0000-0000-0000-000000000101";
const VEHICLE_B = "00000000-0000-0000-0000-000000000102";

const lookupResult: VehicleLookupResult = {
  plate: "1234567",
  make: "Toyota",
  model: "Corolla",
  year: 2022,
  vehicleType: "CAR",
  fuelType: "HYBRID",
  testValidUntil: null,
};

function createFakePrisma() {
  const vehicles = new Map<string, Vehicle>();
  let nextId = 200;

  return {
    vehicle: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: Omit<Vehicle, "id" | "createdAt" | "updatedAt">;
        }): Promise<Vehicle> => {
          const duplicate = [...vehicles.values()].some(
            (vehicle) => vehicle.userId === data.userId && vehicle.plate === data.plate,
          );
          if (duplicate) {
            throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
              code: "P2002",
              clientVersion: "test",
            });
          }

          const now = new Date();
          const vehicle: Vehicle = {
            id: `00000000-0000-0000-0000-${String(nextId++).padStart(12, "0")}`,
            createdAt: now,
            updatedAt: now,
            ...data,
          };
          vehicles.set(vehicle.id, vehicle);
          return vehicle;
        },
      ),
      count: jest.fn(
        async ({ where }: { where: { userId: string } }): Promise<number> =>
          [...vehicles.values()].filter((vehicle) => vehicle.userId === where.userId).length,
      ),
      findMany: jest.fn(async ({ where }: { where: { userId: string } }): Promise<Vehicle[]> =>
        [...vehicles.values()]
          .filter((vehicle) => vehicle.userId === where.userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
      ),
      findFirst: jest.fn(
        async ({ where }: { where: { id: string; userId: string } }): Promise<Vehicle | null> => {
          const vehicle = vehicles.get(where.id);
          return vehicle?.userId === where.userId ? vehicle : null;
        },
      ),
      update: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; userId: string };
          data: Partial<Vehicle>;
        }): Promise<Vehicle> => {
          const vehicle = vehicles.get(where.id);
          if (!vehicle || vehicle.userId !== where.userId) {
            throw new Prisma.PrismaClientKnownRequestError("Record not found", {
              code: "P2025",
              clientVersion: "test",
            });
          }
          Object.assign(vehicle, data, { updatedAt: new Date() });
          return vehicle;
        },
      ),
      deleteMany: jest.fn(
        async ({
          where,
        }: {
          where: { id: string; userId: string };
        }): Promise<{ count: number }> => {
          const vehicle = vehicles.get(where.id);
          if (!vehicle || vehicle.userId !== where.userId) {
            return { count: 0 };
          }
          vehicles.delete(where.id);
          return { count: 1 };
        },
      ),
    },
    clear: () => {
      vehicles.clear();
      nextId = 200;
    },
    seed: (...items: Vehicle[]) => {
      for (const item of items) {
        vehicles.set(item.id, item);
      }
    },
    all: () => [...vehicles.values()],
  };
}

function makeVehicle(id: string, userId: string, plate: string, createdAt: string): Vehicle {
  const date = new Date(createdAt);
  return {
    id,
    userId,
    plate,
    make: "Toyota",
    model: "Corolla",
    year: 2022,
    vehicleType: "CAR",
    fuelType: "HYBRID",
    currentKm: 85000,
    kmUpdatedAt: date,
    lastServiceKm: null,
    lastServiceDate: null,
    createdAt: date,
    updatedAt: date,
  };
}

describe("Vehicles API (e2e, fake database)", () => {
  let app: INestApplication;
  const jwt = new JwtService();
  const fakePrisma = createFakePrisma();
  const plateLookupMock = {
    lookup: jest.fn<Promise<VehicleLookupResult>, [string]>(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        ThrottlerModule.forRoot({
          throttlers: [{ ttl: 60_000, limit: 10 }],
        }),
      ],
      controllers: [VehiclesController],
      providers: [
        VehiclesService,
        JwtStrategy,
        { provide: PrismaService, useValue: fakePrisma },
        { provide: PlateLookupService, useValue: plateLookupMock },
        { provide: ConfigService, useValue: { getOrThrow: () => ACCESS_SECRET } },
      ],
    })
      // The rate limit has its own test in vehicles.controller.spec.ts; here it would only
      // get in the way, because this file sends more than 10 POSTs.
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    fakePrisma.clear();
    jest.clearAllMocks();
    plateLookupMock.lookup.mockResolvedValue(lookupResult);
  });

  function authHeader(userId: string): string {
    const token = jwt.sign({ sub: userId, role: "PRIVATE", type: "access" } satisfies JwtPayload, {
      secret: ACCESS_SECRET,
    });
    return `Bearer ${token}`;
  }

  it("requires an access token", async () => {
    await request(app.getHttpServer()).get("/api/vehicles").expect(401);
  });

  it("creates a vehicle from registry data, normalizing the plate", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/vehicles")
      .set("Authorization", authHeader(USER_A))
      .send({ plate: "123-4567", currentKm: 85000 })
      .expect(201);

    expect(plateLookupMock.lookup).toHaveBeenCalledWith("1234567");
    expect(response.body).toMatchObject({
      plate: "1234567",
      make: "Toyota",
      model: "Corolla",
      year: 2022,
      vehicleType: "CAR",
      fuelType: "HYBRID",
      currentKm: 85000,
    });
    expect(response.body).not.toHaveProperty("userId");
    expect(fakePrisma.all()).toHaveLength(1);
  });

  it("rejects invalid plates and mileage", async () => {
    await request(app.getHttpServer())
      .post("/api/vehicles")
      .set("Authorization", authHeader(USER_A))
      .send({ plate: "1234", currentKm: 85000 })
      .expect(400);

    await request(app.getHttpServer())
      .post("/api/vehicles")
      .set("Authorization", authHeader(USER_A))
      .send({ plate: "1234567", currentKm: 2_000_001 })
      .expect(400);

    await request(app.getHttpServer())
      .post("/api/vehicles")
      .set("Authorization", authHeader(USER_A))
      .send({ plate: "1234567", currentKm: null })
      .expect(400);

    expect(plateLookupMock.lookup).not.toHaveBeenCalled();
  });

  it("returns 409 when the same user adds a plate twice", async () => {
    const addVehicle = () =>
      request(app.getHttpServer())
        .post("/api/vehicles")
        .set("Authorization", authHeader(USER_A))
        .send({ plate: "1234567", currentKm: 85000 });

    await addVehicle().expect(201);
    await addVehicle().expect(409);
  });

  it("lists only the current user's vehicles, newest first", async () => {
    fakePrisma.seed(
      makeVehicle(VEHICLE_A, USER_A, "1111111", "2026-01-01T00:00:00Z"),
      makeVehicle(VEHICLE_B, USER_A, "2222222", "2026-02-01T00:00:00Z"),
      makeVehicle(
        "00000000-0000-0000-0000-000000000103",
        USER_B,
        "3333333",
        "2026-03-01T00:00:00Z",
      ),
    );

    const response = await request(app.getHttpServer())
      .get("/api/vehicles")
      .set("Authorization", authHeader(USER_A))
      .expect(200);

    expect(response.body.map((vehicle: VehicleResponseDto) => vehicle.plate)).toEqual([
      "2222222",
      "1111111",
    ]);
    expect(response.body.every((vehicle: VehicleResponseDto) => !("userId" in vehicle))).toBe(true);
  });

  it("returns 404 rather than exposing another user's vehicle", async () => {
    fakePrisma.seed(makeVehicle(VEHICLE_A, USER_A, "1111111", "2026-01-01T00:00:00Z"));

    await request(app.getHttpServer())
      .get(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_A))
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_B))
      .expect(404);
  });

  it("updates mileage for its owner and returns 404 for another user", async () => {
    fakePrisma.seed(makeVehicle(VEHICLE_A, USER_A, "1111111", "2026-01-01T00:00:00Z"));

    const updated = await request(app.getHttpServer())
      .patch(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_A))
      .send({ currentKm: 80000 })
      .expect(200);

    expect(updated.body.currentKm).toBe(80000);
    expect(updated.body.kmUpdatedAt).not.toBe("2026-01-01T00:00:00.000Z");

    await request(app.getHttpServer())
      .patch(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_B))
      .send({ currentKm: 90000 })
      .expect(404);
  });

  it("deletes only the owner's vehicle and returns 204", async () => {
    fakePrisma.seed(makeVehicle(VEHICLE_A, USER_A, "1111111", "2026-01-01T00:00:00Z"));

    await request(app.getHttpServer())
      .delete(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_B))
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_A))
      .expect(204);

    expect(fakePrisma.all()).toHaveLength(0);
  });

  it("rejects a non-UUID vehicle id", async () => {
    await request(app.getHttpServer())
      .get("/api/vehicles/not-a-uuid")
      .set("Authorization", authHeader(USER_A))
      .expect(400);
  });

  it("saves and returns the last-service baseline, and validates it", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/vehicles")
      .set("Authorization", authHeader(USER_A))
      .send({
        plate: "1234567",
        currentKm: 85000,
        lastServiceKm: 80000,
        lastServiceDate: "2026-05-14",
      })
      .expect(201);
    expect(created.body.lastServiceKm).toBe(80000);
    expect(created.body.lastServiceDate).toBe("2026-05-14");

    const invalidBodies = [
      { plate: "2222222", currentKm: 85000, lastServiceKm: 85001 },
      { plate: "2222222", currentKm: 85000, lastServiceKm: -1 },
      { plate: "2222222", currentKm: 85000, lastServiceKm: 1.5 },
      { plate: "2222222", currentKm: 85000, lastServiceDate: "14/05/2026" },
      { plate: "2222222", currentKm: 85000, lastServiceDate: "2026-02-30" },
      { plate: "2222222", currentKm: 85000, lastServiceDate: "2999-01-01" },
    ];
    for (const body of invalidBodies) {
      await request(app.getHttpServer())
        .post("/api/vehicles")
        .set("Authorization", authHeader(USER_A))
        .send(body)
        .expect(400);
    }
    expect(fakePrisma.all()).toHaveLength(1);
  });

  it("treats a missing or null baseline as unknown", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/vehicles")
      .set("Authorization", authHeader(USER_A))
      .send({ plate: "1234567", currentKm: 85000, lastServiceKm: null, lastServiceDate: null })
      .expect(201);
    expect(created.body.lastServiceKm).toBeNull();
    expect(created.body.lastServiceDate).toBeNull();
  });

  it("updates the baseline alone, checks it against the mileage, and can clear it", async () => {
    fakePrisma.seed(makeVehicle(VEHICLE_A, USER_A, "1111111", "2026-01-01T00:00:00Z"));
    const server = app.getHttpServer();

    const updated = await request(server)
      .patch(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_A))
      .send({ lastServiceKm: 80000, lastServiceDate: "2026-05-14" })
      .expect(200);
    expect(updated.body).toMatchObject({
      currentKm: 85000,
      lastServiceKm: 80000,
      lastServiceDate: "2026-05-14",
    });
    // The mileage was not part of the request, so its timestamp is untouched.
    expect(updated.body.kmUpdatedAt).toBe("2026-01-01T00:00:00.000Z");

    await request(server)
      .patch(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_A))
      .send({ lastServiceKm: 85001 })
      .expect(400);

    await request(server)
      .patch(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_B))
      .send({ lastServiceKm: 100 })
      .expect(404);

    const cleared = await request(server)
      .patch(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_A))
      .send({ lastServiceKm: null, lastServiceDate: null })
      .expect(200);
    expect(cleared.body.lastServiceKm).toBeNull();
    expect(cleared.body.lastServiceDate).toBeNull();

    await request(server)
      .patch(`/api/vehicles/${VEHICLE_A}`)
      .set("Authorization", authHeader(USER_A))
      .send({})
      .expect(400);
  });

  it("refuses the 21st vehicle with 409 and does not count other users' vehicles", async () => {
    for (let i = 0; i < 20; i++) {
      const id = `00000000-0000-0000-0000-${String(1000 + i).padStart(12, "0")}`;
      fakePrisma.seed(makeVehicle(id, USER_A, String(3000000 + i), "2026-01-01T00:00:00Z"));
    }

    await request(app.getHttpServer())
      .post("/api/vehicles")
      .set("Authorization", authHeader(USER_A))
      .send({ plate: "1234567", currentKm: 85000 })
      .expect(409);
    expect(plateLookupMock.lookup).not.toHaveBeenCalled();

    await request(app.getHttpServer())
      .post("/api/vehicles")
      .set("Authorization", authHeader(USER_B))
      .send({ plate: "1234567", currentKm: 85000 })
      .expect(201);
  });
});
