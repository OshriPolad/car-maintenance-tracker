import { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import {
  ThrottlerException,
  ThrottlerGuard,
  ThrottlerModule,
  ThrottlerStorage,
} from "@nestjs/throttler";
import { VehiclesController } from "./vehicles.controller";
import { VehiclesService } from "./vehicles.service";

describe("VehiclesController rate limit", () => {
  let guard: ThrottlerGuard;
  let controller: VehiclesController;

  const vehiclesServiceMock = {
    create: jest.fn(),
    list: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  const createMockContext = (): ExecutionContext => {
    const req = {
      ip: "127.0.0.1",
      ips: [],
      method: "POST",
      url: "/api/vehicles",
      headers: {},
      body: { plate: "1234567", currentKm: 45000 },
      user: { id: "00000000-0000-0000-0000-000000000001", role: "PRIVATE" },
    };
    const res = {
      header: jest.fn(),
      setHeader: jest.fn(),
    };

    return {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => res,
        getNext: () => jest.fn(),
      }),
      getClass: () => VehiclesController,
      getHandler: () => VehiclesController.prototype.create,
      getArgs: () => [req, res],
      getArgByIndex: (i: number) => (i === 0 ? req : res),
      switchToRpc: () => ({}) as never,
      switchToWs: () => ({}) as never,
      getType: () => "http",
    } as unknown as ExecutionContext;
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const moduleRef = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [{ ttl: 60_000, limit: 10 }],
        }),
      ],
      controllers: [VehiclesController],
      providers: [{ provide: VehiclesService, useValue: vehiclesServiceMock }],
    }).compile();

    controller = moduleRef.get(VehiclesController);
    const reflector = moduleRef.get(Reflector);
    const storage = moduleRef.get(ThrottlerStorage);
    const options = moduleRef.get("THROTTLER:MODULE_OPTIONS");

    guard = new ThrottlerGuard(options, storage, reflector);
  });

  it("rejects the 11th POST /api/vehicles request within a minute with 429", async () => {
    const context = createMockContext();

    for (let i = 0; i < 10; i += 1) {
      await expect(guard.canActivate(context)).resolves.toBe(true);
    }

    let caught: unknown;
    try {
      await guard.canActivate(context);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ThrottlerException);
    expect((caught as ThrottlerException).getStatus()).toBe(429);
    expect(controller).toBeDefined();
  });
});
