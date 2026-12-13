// Sentry for the browser. Disabled when VITE_SENTRY_DSN is not set (local development).
import * as Sentry from "@sentry/react";
import { scrubSentryEvent } from "@cmt/shared";

const dsn = import.meta.env.VITE_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    // Remove tokens, cookies, bodies and query strings, and mask emails and plates, before an
    // error report leaves the browser (the same function as the API uses).
    beforeSend: (event) => scrubSentryEvent(event),
  });
}
