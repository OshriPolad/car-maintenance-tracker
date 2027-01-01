import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import { ThrottlerModule } from "@nestjs/throttler";
import type { ServiceRecord, ServiceTemplate, Vehicle } from "@prisma/client";
import request from "supertest";
import type { JwtPayload } from "../auth/auth.service";
import { JwtStrategy } from "../auth/jwt.strategy";
import { PrismaService } from "../prisma/prisma.service";
import { VehicleServicesController } from "./vehicle-services.controller";
import { VehicleServicesService } from "./vehicle-services.service";

const ACCESS_SECRET = "test-access-secret";
const USER_A = "00000000-0000-0000-0000-000000000001";
const USER_B = "00000000-0000-0000-0000-000000000002";
const VEHICLE_A = "00000000-0000-0000-0000-000000000101";
const VEHICLE_A2 = "00000000-0000-0000-0000-000000000102";
const VEHICLE_UNKNOWN_MODEL = "00000000-0000-0000-0000-000000000103";
const MISSING_ID = "00000000-0000-0000-0000-000000000999";

/** In-memory stand-in for the three Prisma models these endpoints use. */
function createFakePrisma() {
  const vehicles = new Map<string, Vehicle>();
  const templates: ServiceTemplate[] = [];
  const records = new Map<string, ServiceRecord>();
  let nextRecordId = 500;

  const fake = {
    vehicle: {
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
            throw new Error("Record not found");
          }
          Object.assign(vehicle, data);
          return vehicle;
        },
      ),
    },
    serviceTemplate: {
      findMany: jest.fn(
        async ({
          where,
        }: {
          where: { yearFrom: { lte: number }; yearTo: { gte: number } };
        }): Promise<ServiceTemplate[]> =>
          templates.filter(
            (row) => row.yearFrom <= where.yearFrom.lte && row.yearTo >= where.yearTo.gte,
          ),
      ),
    },
    serviceRecord: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: Omit<ServiceRecord, "id" | "createdAt">;
        }): Promise<ServiceRecord> => {
          const id = `00000000-0000-0000-0000-${String(nextRecordId).padStart(12, "0")}`;
          // Later rows get a later createdAt, like a real database.
          const record: ServiceRecord = {
            id,
            createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, nextRecordId)),
            ...data,
          };
          nextRecordId++;
          records.set(id, record);
          return record;
        },
      ),
      findMany: jest.fn(
        async ({
          where,
          orderBy,
        }: {
          where: { vehicleId: string };
          orderBy?: unknown;
        }): Promise<ServiceRecord[]> => {
          const found = [...records.values()].filter((r) => r.vehicleId === where.vehicleId);
          if (!orderBy) return found;
          return found.sort(
            (a, b) =>
              b.date.getTime() - a.date.getTime() || b.createdAt.getTime() - a.createdAt.getTime(),
          );
        },
      ),
      deleteMany: jest.fn(
        async ({
          where,
        }: {
          where: { id: string; vehicleId: string };
        }): Promise<{ count: number }> => {
          const record = records.get(where.id);
          if (!record || record.vehicleId !== where.vehicleId) {
            return { count: 0 };
          }
          records.delete(where.id);
          return { count: 1 };
        },
      ),
    },
    reset: () => {
      vehicles.clear();
      templates.length = 0;
      records.clear();
      nextRecordId = 500;
    },
    seedVehicles: (...items: Vehicle[]) => items.forEach((item) => vehicles.set(item.id, item)),
    seedTemplates: (...items: ServiceTemplate[]) => templates.push(...items),
    vehicleById: (id: string) => vehicles.get(id),
    allRecords: () => [...records.values()],
  };

  // The real client hands the callback a transaction client; the fake has no rollback, so the
  // callback simply runs against the same in-memory data.
  const $transaction = jest.fn(async <T>(run: (tx: typeof fake) => Promise<T>): Promise<T> =>
    run(fake),
  );
  return { ...fake, $transaction };
}

function makeVehicle(id: string, userId: string, overrides: Partial<Vehicle> = {}): Vehicle {
  const date = new Date("2026-01-01T00:00:00Z");
  return {
    id,
    userId,
    plate: "1234567",
    // What the registry lookup really returns for a hybrid Corolla: Hebrew make with the
    // country, the registry model name, and PETROL (the registry reports hybrids as petrol).
    make: "טויוטה יפן",
    model: "COROLLA SDN HSD",
    year: 2022,
    vehicleType: "CAR",
    fuelType: "PETROL",
    engineCode: null,
    modelCode: null,
    currentKm: 67000,
    kmUpdatedAt: date,
    lastServiceKm: null,
    lastServiceDate: null,
    createdAt: date,
    updatedAt: date,
    ...overrides,
  };
}

function makeTemplate(
  serviceKey: string,
  overrides: Partial<ServiceTemplate> = {},
): ServiceTemplate {
  const date = new Date("2026-01-01T00:00:00Z");
  return {
    id: `template-${serviceKey}`,
    make: "Toyota",
    model: "Corolla Hybrid",
    registryMakes: ["טויוטה"],
    registryModels: ["COROLLA SDN HSD", "COROLLA HSD HB"],
    registryEngineCodes: [],
    engineCodeRequired: false,
    registryModelCodes: [],
    registryStrictModels: [],
    registryStrictYears: [],
    vehicleType: "CAR",
    yearFrom: 2019,
    yearTo: 2025,
    fuelType: "HYBRID",
    serviceKey,
    name: serviceKey,
    intervalKm: 15000,
    intervalMonths: 12,
    firstAtKm: null,
    actions: ["Replace"],
    parts: [{ name: "Part", quantity: 1 }],
    costMin: 400,
    costMax: 900,
    cost: { independentMin: 400, independentMax: 600, authorizedMin: 600, authorizedMax: 900 },
    sourcesCount: 2,
    verified: false,
    notes: null,
    source: "test fixture",
    createdAt: date,
    updatedAt: date,
    ...overrides,
  };
}

describe("Vehicle services API (e2e, fake database)", () => {
  let app: INestApplication;
  const jwt = new JwtService();
  const fakePrisma = createFakePrisma();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 1000 }] }),
      ],
      controllers: [VehicleServicesController],
      providers: [
        VehicleServicesService,
        JwtStrategy,
        { provide: PrismaService, useValue: fakePrisma },
        { provide: ConfigService, useValue: { getOrThrow: () => ACCESS_SECRET } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    fakePrisma.reset();
    jest.clearAllMocks();
    fakePrisma.seedVehicles(
      makeVehicle(VEHICLE_A, USER_A),
      makeVehicle(VEHICLE_A2, USER_A, { plate: "7654321" }),
      makeVehicle(VEHICLE_UNKNOWN_MODEL, USER_A, { plate: "5555555", model: "TL" }),
    );
    fakePrisma.seedTemplates(
      makeTemplate("oil-change"),
      makeTemplate("spark-plugs", { intervalKm: 60000, intervalMonths: null }),
      makeTemplate("timing-belt", { intervalKm: null, intervalMonths: null }),
      // A different model and a different year range: must never be mixed in.
      makeTemplate("other-model-service", { model: "Yaris", registryModels: ["YARIS"] }),
      makeTemplate("old-generation-service", { yearFrom: 2010, yearTo: 2018 }),
    );
  });

  function authHeader(userId: string): string {
    const token = jwt.sign({ sub: userId, role: "PRIVATE", type: "access" } satisfies JwtPayload, {
      secret: ACCESS_SECRET,
    });
    return `Bearer ${token}`;
  }

  const visit = { date: "2026-03-10", km: 68000, serviceKeys: ["oil-change", "spark-plugs"] };

  describe("GET next-services", () => {
    it("matches a real registry vehicle (hybrid reported as petrol) and calculates from the baseline", async () => {
      const response = await request(app.getHttpServer())
        .get(`/api/vehicles/${VEHICLE_A}/next-services`)
        .set("Authorization", authHeader(USER_A))
        .expect(200);

      expect(response.body.match).toBe("matched");
      expect(response.body.templateName).toBe("Toyota Corolla Hybrid (2019-2025)");

      const scheduled = response.body.scheduled as {
        item: { id: string };
        dueAtKm: number;
        assumed: boolean;
        status: string;
      }[];
      expect(scheduled.map((s) => s.item.id).sort()).toEqual(["oil-change", "spark-plugs"]);
      // 67,000 km and no history: assumed serviced on schedule, never calculated from 0 km.
      const oil = scheduled.find((s) => s.item.id === "oil-change");
      expect(oil).toMatchObject({ dueAtKm: 75000, assumed: true, status: "ok" });
      expect(scheduled.find((s) => s.item.id === "spark-plugs")).toMatchObject({ dueAtKm: 120000 });

      expect(response.body.askGarage).toHaveLength(1);
      expect(response.body.askGarage[0].item.id).toBe("timing-belt");
    });

    it("uses the last-service km the user gave", async () => {
      fakePrisma.seedVehicles(
        makeVehicle(VEHICLE_A, USER_A, { currentKm: 80000, lastServiceKm: 60000 }),
      );

      const response = await request(app.getHttpServer())
        .get(`/api/vehicles/${VEHICLE_A}/next-services`)
        .set("Authorization", authHeader(USER_A))
        .expect(200);

      const oil = (response.body.scheduled as { item: { id: string } }[]).find(
        (s) => s.item.id === "oil-change",
      );
      expect(oil).toMatchObject({ dueAtKm: 75000, status: "overdue" });
    });

    it("answers 200 with no-template when we have no schedule for the model", async () => {
      const response = await request(app.getHttpServer())
        .get(`/api/vehicles/${VEHICLE_UNKNOWN_MODEL}/next-services`)
        .set("Authorization", authHeader(USER_A))
        .expect(200);

      expect(response.body).toEqual({
        match: "no-template",
        templateName: null,
        scheduled: [],
        askGarage: [],
      });
    });
  });

  describe("service records", () => {
    it("logs a visit as one record per service, with the cost and notes on the first only", async () => {
      const response = await request(app.getHttpServer())
        .post(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .send({ ...visit, cost: 1200, notes: "at the dealer" })
        .expect(201);

      expect(response.body).toHaveLength(2);
      expect(response.body[0]).toMatchObject({
        serviceKey: "oil-change",
        date: "2026-03-10",
        km: 68000,
        cost: 1200,
        notes: "at the dealer",
      });
      expect(response.body[1]).toMatchObject({
        serviceKey: "spark-plugs",
        cost: null,
        notes: null,
      });
      expect(response.body[0]).not.toHaveProperty("vehicleId");
      expect(fakePrisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it("raises the vehicle mileage when the visit km is higher, and never lowers it", async () => {
      await request(app.getHttpServer())
        .post(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .send(visit)
        .expect(201);
      expect(fakePrisma.vehicleById(VEHICLE_A)?.currentKm).toBe(68000);

      await request(app.getHttpServer())
        .post(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .send({ date: "2025-03-10", km: 50000, serviceKeys: ["oil-change"] })
        .expect(201);
      expect(fakePrisma.vehicleById(VEHICLE_A)?.currentKm).toBe(68000);
    });

    it("moves the due km after a service is logged", async () => {
      await request(app.getHttpServer())
        .post(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .send({ date: "2026-03-10", km: 68000, serviceKeys: ["oil-change"] })
        .expect(201);

      const response = await request(app.getHttpServer())
        .get(`/api/vehicles/${VEHICLE_A}/next-services`)
        .set("Authorization", authHeader(USER_A))
        .expect(200);

      const oil = (response.body.scheduled as { item: { id: string } }[]).find(
        (s) => s.item.id === "oil-change",
      );
      expect(oil).toMatchObject({ dueAtKm: 83000, assumed: false });
    });

    it("lists the history newest first and only for that vehicle", async () => {
      const server = app.getHttpServer();
      await request(server)
        .post(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .send({ date: "2025-01-05", km: 50000, serviceKeys: ["oil-change"] })
        .expect(201);
      await request(server)
        .post(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .send({ date: "2026-03-10", km: 68000, serviceKeys: ["oil-change"] })
        .expect(201);
      await request(server)
        .post(`/api/vehicles/${VEHICLE_A2}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .send({ date: "2026-04-01", km: 67000, serviceKeys: ["spark-plugs"] })
        .expect(201);

      const response = await request(server)
        .get(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .expect(200);

      expect((response.body as { date: string }[]).map((r) => r.date)).toEqual([
        "2026-03-10",
        "2025-01-05",
      ]);
    });

    it("rejects invalid visits and saves nothing", async () => {
      const invalidBodies = [
        { ...visit, serviceKeys: [] },
        { ...visit, serviceKeys: ["oil-change", "not-in-this-schedule"] },
        { ...visit, serviceKeys: ["other-model-service"] },
        { ...visit, serviceKeys: ["oil-change", "oil-change"] },
        { ...visit, serviceKeys: Array.from({ length: 31 }, (_, i) => `key-${i}`) },
        { ...visit, serviceKeys: "oil-change" },
        { ...visit, date: "2999-01-01" },
        { ...visit, date: "10/03/2026" },
        { ...visit, date: "2026-02-30" },
        { ...visit, km: -1 },
        { ...visit, km: 2_000_001 },
        { ...visit, km: 68000.5 },
        { ...visit, cost: -5 },
        { ...visit, cost: 12.5 },
        { ...visit, notes: "x".repeat(1001) },
        { date: visit.date, km: visit.km },
      ];

      for (const body of invalidBodies) {
        await request(app.getHttpServer())
          .post(`/api/vehicles/${VEHICLE_A}/service-records`)
          .set("Authorization", authHeader(USER_A))
          .send(body)
          .expect(400);
      }
      expect(fakePrisma.allRecords()).toHaveLength(0);
      expect(fakePrisma.vehicleById(VEHICLE_A)?.currentKm).toBe(67000);
    });

    it("rejects a visit for a vehicle with no schedule", async () => {
      await request(app.getHttpServer())
        .post(`/api/vehicles/${VEHICLE_UNKNOWN_MODEL}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .send(visit)
        .expect(400);
    });

    it("deletes a record with 204, and only through its own vehicle", async () => {
      const server = app.getHttpServer();
      const created = await request(server)
        .post(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .send(visit)
        .expect(201);
      const recordId = (created.body as { id: string }[])[0].id;

      // The right record id under the user's OTHER vehicle: 404, nothing deleted.
      await request(server)
        .delete(`/api/vehicles/${VEHICLE_A2}/service-records/${recordId}`)
        .set("Authorization", authHeader(USER_A))
        .expect(404);
      expect(fakePrisma.allRecords()).toHaveLength(2);

      await request(server)
        .delete(`/api/vehicles/${VEHICLE_A}/service-records/${recordId}`)
        .set("Authorization", authHeader(USER_A))
        .expect(204);
      expect(fakePrisma.allRecords()).toHaveLength(1);

      await request(server)
        .delete(`/api/vehicles/${VEHICLE_A}/service-records/${recordId}`)
        .set("Authorization", authHeader(USER_A))
        .expect(404);
    });
  });

  describe("access control", () => {
    it("requires an access token on every route", async () => {
      const server = app.getHttpServer();
      await request(server).get(`/api/vehicles/${VEHICLE_A}/next-services`).expect(401);
      await request(server).get(`/api/vehicles/${VEHICLE_A}/service-records`).expect(401);
      await request(server)
        .post(`/api/vehicles/${VEHICLE_A}/service-records`)
        .send(visit)
        .expect(401);
      await request(server)
        .delete(`/api/vehicles/${VEHICLE_A}/service-records/${MISSING_ID}`)
        .expect(401);
    });

    it("answers 404 to another user on every route and changes nothing (IDOR)", async () => {
      const server = app.getHttpServer();
      const created = await request(server)
        .post(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_A))
        .send(visit)
        .expect(201);
      const recordId = (created.body as { id: string }[])[0].id;

      await request(server)
        .get(`/api/vehicles/${VEHICLE_A}/next-services`)
        .set("Authorization", authHeader(USER_B))
        .expect(404);
      await request(server)
        .get(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_B))
        .expect(404);
      await request(server)
        .post(`/api/vehicles/${VEHICLE_A}/service-records`)
        .set("Authorization", authHeader(USER_B))
        .send({ ...visit, km: 99000 })
        .expect(404);
      await request(server)
        .delete(`/api/vehicles/${VEHICLE_A}/service-records/${recordId}`)
        .set("Authorization", authHeader(USER_B))
        .expect(404);

      expect(fakePrisma.allRecords()).toHaveLength(2);
      expect(fakePrisma.vehicleById(VEHICLE_A)?.currentKm).toBe(68000);
    });

    it("answers 404 for a vehicle that does not exist and 400 for ids that are not UUIDs", async () => {
      const server = app.getHttpServer();
      await request(server)
        .get(`/api/vehicles/${MISSING_ID}/next-services`)
        .set("Authorization", authHeader(USER_A))
        .expect(404);
      await request(server)
        .get("/api/vehicles/not-a-uuid/next-services")
        .set("Authorization", authHeader(USER_A))
        .expect(400);
      await request(server)
        .delete(`/api/vehicles/${VEHICLE_A}/service-records/not-a-uuid`)
        .set("Authorization", authHeader(USER_A))
        .expect(400);
    });
  });
});
