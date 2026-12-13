/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Full API base URL in production, e.g. https://cmt-api.onrender.com/api. Defaults to /api (dev proxy). */
  readonly VITE_API_URL?: string;
  readonly VITE_SENTRY_DSN?: string;
  /** "true" = answer the service endpoints with fake data (see src/lib/services.ts). Development only. */
  readonly VITE_FAKE_SERVICES?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
