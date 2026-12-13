import { Logger } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

/**
 * Security event log. Owner: DevSecOps (Oshri).
 *
 * One structured JSON line per event, so the host's logs (Render) can be searched and counted:
 *   {"type":"security_event","event":"http_401","method":"POST","route":"/api/auth/login"}
 *
 * PRIVACY RULES - an event never contains:
 * - an email, a license plate, a token, a password, a request body or a query string,
 * - the real URL (it can hold a plate): only the ROUTE PATTERN is logged, e.g. /api/vehicles/:id,
 * - an IP address.
 * A user id is logged only where the request already carries one (a valid access token).
 */
export type SecurityEventName =
  "login_failed" | "refresh_token_reuse" | "http_400" | "http_401" | "http_403" | "http_429";

export interface SecurityEventFields {
  method?: string;
  /** Route pattern, never the real URL. */
  route?: string;
  userId?: string;
}

const logger = new Logger("SecurityEvent");

export function logSecurityEvent(event: SecurityEventName, fields: SecurityEventFields = {}): void {
  logger.warn(JSON.stringify({ type: "security_event", event, ...fields }));
}

/** Answers that are worth a line: rejected input, missing or bad login, forbidden, rate limited. */
const LOGGED_STATUSES: Partial<Record<number, SecurityEventName>> = {
  400: "http_400",
  401: "http_401",
  403: "http_403",
  429: "http_429",
};

interface RequestWithUser extends Request {
  user?: { id?: unknown };
}

/**
 * Express middleware: after the answer is sent, logs one event for a 400, 401, 403 or 429.
 * It runs for every request, including the ones a guard rejected before any controller ran.
 */
export function securityEventsMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.on("finish", () => {
    const event = LOGGED_STATUSES[res.statusCode];
    if (!event) return;

    const route = req.route as { path?: unknown } | undefined;
    const userId = (req as RequestWithUser).user?.id;
    logSecurityEvent(event, {
      method: req.method,
      // req.route exists only when a route matched; then baseUrl + path is the pattern.
      route: typeof route?.path === "string" ? `${req.baseUrl}${route.path}` : "unmatched",
      ...(typeof userId === "string" ? { userId } : {}),
    });
  });
  next();
}
