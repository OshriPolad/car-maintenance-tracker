import {
  type ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { CRON_SECRET_HEADER, CronSecretGuard } from "./cron-secret.guard";

const SECRET = "a".repeat(40);

function contextWith(headers: Record<string, string | string[] | undefined>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

describe("CronSecretGuard", () => {
  const guard = new CronSecretGuard();
  const original = process.env.REMINDERS_CRON_SECRET;

  afterEach(() => {
    if (original === undefined) delete process.env.REMINDERS_CRON_SECRET;
    else process.env.REMINDERS_CRON_SECRET = original;
  });

  it("answers 503 when the secret is not set", () => {
    delete process.env.REMINDERS_CRON_SECRET;
    expect(() => guard.canActivate(contextWith({ [CRON_SECRET_HEADER]: SECRET }))).toThrow(
      ServiceUnavailableException,
    );
  });

  it("answers 503 when the configured secret is too short, even if the header matches it", () => {
    process.env.REMINDERS_CRON_SECRET = "short";
    expect(() => guard.canActivate(contextWith({ [CRON_SECRET_HEADER]: "short" }))).toThrow(
      ServiceUnavailableException,
    );
  });

  it("answers 401 without the header", () => {
    process.env.REMINDERS_CRON_SECRET = SECRET;
    expect(() => guard.canActivate(contextWith({}))).toThrow(UnauthorizedException);
  });

  it("answers 401 for a wrong secret, of the same or another length", () => {
    process.env.REMINDERS_CRON_SECRET = SECRET;
    expect(() => guard.canActivate(contextWith({ [CRON_SECRET_HEADER]: "b".repeat(40) }))).toThrow(
      UnauthorizedException,
    );
    expect(() => guard.canActivate(contextWith({ [CRON_SECRET_HEADER]: "a".repeat(39) }))).toThrow(
      UnauthorizedException,
    );
  });

  it("answers 401 when the header was sent more than once", () => {
    process.env.REMINDERS_CRON_SECRET = SECRET;
    expect(() =>
      guard.canActivate(contextWith({ [CRON_SECRET_HEADER]: [SECRET, SECRET] })),
    ).toThrow(UnauthorizedException);
  });

  it("lets the request through with the right secret", () => {
    process.env.REMINDERS_CRON_SECRET = SECRET;
    expect(guard.canActivate(contextWith({ [CRON_SECRET_HEADER]: SECRET }))).toBe(true);
  });
});
