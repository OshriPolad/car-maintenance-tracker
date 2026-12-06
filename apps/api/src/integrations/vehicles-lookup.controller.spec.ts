import { type INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import { ThrottlerGuard } from "@nestjs/throttler";
import request from "supertest";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { JwtStrategy } from "../auth/jwt.strategy";
import { PlateLookupService } from "./plate-lookup.service";
import { VehiclesLookupController } from "./vehicles-lookup.controller";

describe("VehiclesLookupController", () => {
  let controller: VehiclesLookupController;
  const mockLookup = jest.fn();

  beforeEach(async () => {
    jest.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      controllers: [VehiclesLookupController],
      providers: [
        {
          provide: PlateLookupService,
          useValue: { lookup: mockLookup },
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
    expect(res).toEqual(expected);
    expect(mockLookup).toHaveBeenCalledWith("220-12-602");
  });

  it("returns 401 when no bearer token is provided", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PassportModule],
      controllers: [VehiclesLookupController],
      providers: [
        JwtStrategy,
        { provide: PlateLookupService, useValue: { lookup: mockLookup } },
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
