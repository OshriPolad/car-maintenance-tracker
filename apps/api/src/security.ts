import type { INestApplication } from "@nestjs/common";
import helmet from "helmet";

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
 */
export function applySecurity(app: INestApplication): void {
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
