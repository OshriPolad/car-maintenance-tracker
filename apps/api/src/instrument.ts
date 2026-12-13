// Sentry must be initialized before anything else is imported (see main.ts).
// It is disabled when SENTRY_DSN is not set, so local development is not affected.
import * as Sentry from "@sentry/nestjs";
import { scrubSentryEvent } from "@cmt/shared";

const dsn = process.env.SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? "development",
    tracesSampleRate: 0.1,
    // Last line of defence: remove tokens, cookies, bodies and query strings, and mask emails
    // and plates, before any error or trace leaves the server.
    beforeSend: (event) => scrubSentryEvent(event),
    beforeSendTransaction: (event) => scrubSentryEvent(event),
  });
}
