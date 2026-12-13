import type { INestApplication } from "@nestjs/common";
import helmet from "helmet";
import { securityEventsMiddleware } from "./security-events";

/**
 * HTTP security hardening, shared by main.ts and the tests. Owner: DevSecOps (Oshri).
 *
 * helmet sets safe response headers on every response:
 * - Content-Security-Policy: limits where scripts/styles can load from (reduces XSS impact)
 * - Strict-Transport-Security: browsers must use HTTPS
 * - X-Content-Type-Options: nosniff, X-Frame-Options (no clickjacking), Referrer-Policy and more
 * It also removes "X-Powered-By: Express", so we do not advertise the framework.
 *
 * Request bodies are limited to 100kb by the default NestJS body parser (large-payload DoS).
 *
 * It also adds the security event log (see security-events.ts): one line for every 400, 401,
 * 403 and 429 answer, with the route pattern only and no personal data.
 */
export function applySecurity(app: INestApplication): void {
  app.use(securityEventsMiddleware);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // Swagger UI (/api/docs) shows small inline data: images.
          imgSrc: ["'self'", "data:"],
        },
      },
      // The web app runs on another origin (Vercel) and reads API responses through CORS.
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
}
