import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { JwtPayload } from "../auth/auth.service";
import { JwtStrategy } from "../auth/jwt.strategy";
import { ReminderSettingsController } from "./reminder-settings.controller";
import { ReminderSettingsService } from "./reminder-settings.service";

/**
 * Real HTTP requests (Supertest) with the real JwtAuthGuard, JwtStrategy and ValidationPipe.
 * Only the database (ReminderSettingsService) is mocked.
 */
describe("ReminderSettingsController (/users/me/reminder-settings)", () => {
  let app: INestApplication;
  const jwt = new JwtService();
  // Test-only secret - never a real value.
  const ACCESS_SECRET = "test-access-secret";
  const USER_ID = "00000000-0000-0000-0000-000000000001";
  const settingsMock = { get: jest.fn(), update: jest.fn() };
  const saved = { service: true, test: false, updateKm: true };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PassportModule],
      controllers: [ReminderSettingsController],
      providers: [
        JwtStrategy,
        { provide: ReminderSettingsService, useValue: settingsMock },
        { provide: ConfigService, useValue: { getOrThrow: () => ACCESS_SECRET } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    // Same pipe as main.ts.
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.resetAllMocks();
    settingsMock.get.mockResolvedValue(saved);
    settingsMock.update.mockResolvedValue(saved);
  });

  function bearer(): string {
    const token = jwt.sign({ sub: USER_ID, role: "PRIVATE", type: "access" } satisfies JwtPayload, {
      secret: ACCESS_SECRET,
      expiresIn: 60,
    });
    return `Bearer ${token}`;
  }

  it("GET returns the switches of the user in the token", async () => {
    const res = await request(app.getHttpServer())
      .get("/users/me/reminder-settings")
      .set("Authorization", bearer())
      .expect(200);
    expect(res.body).toEqual(saved);
    expect(settingsMock.get).toHaveBeenCalledWith(USER_ID);
  });

  it("GET and PATCH answer 401 without a token", async () => {
    await request(app.getHttpServer()).get("/users/me/reminder-settings").expect(401);
    await request(app.getHttpServer())
      .patch("/users/me/reminder-settings")
      .send({ service: false })
      .expect(401);
    expect(settingsMock.get).not.toHaveBeenCalled();
    expect(settingsMock.update).not.toHaveBeenCalled();
  });

  it("PATCH changes one switch for the user in the token", async () => {
    await request(app.getHttpServer())
      .patch("/users/me/reminder-settings")
      .set("Authorization", bearer())
      .send({ updateKm: false })
      .expect(200);
    expect(settingsMock.update).toHaveBeenCalledWith(USER_ID, { updateKm: false });
  });

  it("PATCH drops fields that are not switches (no way to name another user)", async () => {
    await request(app.getHttpServer())
      .patch("/users/me/reminder-settings")
      .set("Authorization", bearer())
      .send({ test: true, userId: "someone-else" })
      .expect(200);
    expect(settingsMock.update).toHaveBeenCalledWith(USER_ID, { test: true });
  });

  it.each([{ service: "yes" }, { test: 1 }, { updateKm: null }])(
    "PATCH answers 400 for %j",
    async (body) => {
      await request(app.getHttpServer())
        .patch("/users/me/reminder-settings")
        .set("Authorization", bearer())
        .send(body)
        .expect(400);
      expect(settingsMock.update).not.toHaveBeenCalled();
    },
  );
});
