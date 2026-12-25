import { createHash, timingSafeEqual } from "node:crypto";
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";

export const CRON_SECRET_HEADER = "x-cron-secret";
/** Shorter secrets are refused, so a weak value can never protect the endpoint. */
export const MIN_CRON_SECRET_LENGTH = 32;

/**
 * Protects the internal reminders endpoint. Owner: DevSecOps (Oshri).
 *
 * The daily GitHub Actions workflow sends the shared secret in the `x-cron-secret` header.
 * - REMINDERS_CRON_SECRET missing or shorter than 32 characters -> 503 (the feature is off).
 * - Header missing or different -> 401 (and one line in the security event log).
 * Both values are hashed before the comparison, so the comparison takes the same time whatever
 * the length or the content of the header (no timing leak).
 */
@Injectable()
export class CronSecretGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.REMINDERS_CRON_SECRET ?? "";
    if (expected.length < MIN_CRON_SECRET_LENGTH) {
      throw new ServiceUnavailableException("Reminders are not configured");
    }

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers[CRON_SECRET_HEADER];
    const given = typeof header === "string" ? header : "";

    const a = createHash("sha256").update(given).digest();
    const b = createHash("sha256").update(expected).digest();
    if (!timingSafeEqual(a, b)) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
