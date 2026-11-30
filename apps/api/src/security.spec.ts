import { Controller, Get, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { applySecurity } from "./security";

@Controller("ping")
class PingController {
  @Get()
  ping() {
    return { ok: true };
  }
}

describe("applySecurity (HTTP security headers)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [PingController] }).compile();
    app = moduleRef.createNestApplication();
    applySecurity(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("sets the security headers and hides the framework", async () => {
    const res = await request(app.getHttpServer()).get("/ping").expect(200);

    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(res.headers["strict-transport-security"]).toContain("max-age=");
    expect(res.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(res.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("rejects request bodies larger than 100kb", async () => {
    await request(app.getHttpServer())
      .post("/ping")
      .send({ data: "x".repeat(200_000) })
      .expect(413);
  });
});
