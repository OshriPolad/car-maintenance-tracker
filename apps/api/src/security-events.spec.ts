import { EventEmitter } from "node:events";
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  type INestApplication,
  Logger,
  Param,
  UnauthorizedException,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Request, Response } from "express";
import request from "supertest";
import { applySecurity } from "./security";
import { logSecurityEvent, securityEventsMiddleware } from "./security-events";

@Controller("things")
class ThingsController {
  @Get("ok")
  ok() {
    return { ok: true };
  }

  @Get("bad")
  bad(): never {
    throw new BadRequestException("email a@b.co is not valid");
  }

  @Get("private")
  private(): never {
    throw new UnauthorizedException();
  }

  @Get("forbidden")
  forbidden(): never {
    throw new ForbiddenException();
  }

  @Get("lookup/:plate")
  lookup(@Param("plate") plate: string): never {
    throw new BadRequestException(`plate ${plate} is not valid`);
  }
}

describe("security event log", () => {
  let warn: jest.SpyInstance;

  /** The logged lines, parsed. */
  function events(): Record<string, unknown>[] {
    return warn.mock.calls
      .map(([line]) => String(line))
      .filter((line) => line.startsWith("{"))
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  }

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it("writes one structured JSON line per event", () => {
    logSecurityEvent("refresh_token_reuse", { userId: "user-1" });

    expect(events()).toEqual([
      { type: "security_event", event: "refresh_token_reuse", userId: "user-1" },
    ]);
  });

  describe("over HTTP", () => {
    let app: INestApplication;

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [ThingsController],
      }).compile();
      app = moduleRef.createNestApplication();
      applySecurity(app);
      app.setGlobalPrefix("api");
      await app.init();
    });

    afterAll(async () => {
      await app.close();
    });

    it("logs 400, 401 and 403 answers with the method and the route pattern", async () => {
      const server = app.getHttpServer();
      await request(server).get("/api/things/bad").expect(400);
      await request(server).get("/api/things/private").expect(401);
      await request(server).get("/api/things/forbidden").expect(403);

      expect(events()).toEqual([
        { type: "security_event", event: "http_400", method: "GET", route: "/api/things/bad" },
        { type: "security_event", event: "http_401", method: "GET", route: "/api/things/private" },
        {
          type: "security_event",
          event: "http_403",
          method: "GET",
          route: "/api/things/forbidden",
        },
      ]);
    });

    it("never logs the real URL, the query string or the error text", async () => {
      await request(app.getHttpServer())
        .get("/api/things/lookup/1234567?email=a@b.co&token=secret-token")
        .set("Authorization", "Bearer secret-token")
        .expect(400);
      await request(app.getHttpServer()).get("/api/things/bad?email=a@b.co").expect(400);

      const lines = warn.mock.calls.map(([line]) => line as string).join("\n");
      expect(events()[0]).toEqual({
        type: "security_event",
        event: "http_400",
        method: "GET",
        route: "/api/things/lookup/:plate",
      });
      for (const secret of ["1234567", "a@b.co", "secret-token", "not valid"]) {
        expect(lines).not.toContain(secret);
      }
    });

    it("does not log successful answers or unknown addresses", async () => {
      await request(app.getHttpServer()).get("/api/things/ok").expect(200);
      await request(app.getHttpServer()).get("/api/nothing-here").expect(404);

      expect(events()).toEqual([]);
    });
  });

  describe("middleware", () => {
    function run(statusCode: number, req: Partial<Request> & { user?: unknown }): void {
      const res = Object.assign(new EventEmitter(), { statusCode }) as unknown as Response;
      const next = jest.fn();
      securityEventsMiddleware(req as Request, res, next);
      expect(next).toHaveBeenCalledTimes(1);
      (res as unknown as EventEmitter).emit("finish");
    }

    it("adds the user id when the request carries a logged-in user", () => {
      run(429, {
        method: "POST",
        baseUrl: "",
        route: { path: "/api/vehicles" },
        user: { id: "user-1", role: "PRIVATE" },
      });

      expect(events()).toEqual([
        {
          type: "security_event",
          event: "http_429",
          method: "POST",
          route: "/api/vehicles",
          userId: "user-1",
        },
      ]);
    });

    it("logs a rejected request that matched no route as 'unmatched', without its URL", () => {
      run(401, { method: "GET", baseUrl: "", originalUrl: "/api/secret/1234567" });

      expect(events()).toEqual([
        { type: "security_event", event: "http_401", method: "GET", route: "unmatched" },
      ]);
    });

    it("ignores other statuses", () => {
      for (const status of [200, 201, 204, 404, 409, 500, 502]) {
        run(status, { method: "GET", baseUrl: "", route: { path: "/api/x" } });
      }

      expect(events()).toEqual([]);
    });
  });
});
