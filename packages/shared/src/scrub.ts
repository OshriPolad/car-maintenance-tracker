// Removes personal data and secrets from an error report before it leaves our systems.
// Used as Sentry's `beforeSend` in the API and in the web app. Pure function: no Sentry import,
// so it is tested here once and behaves the same on both sides. Owner: DevSecOps (Oshri).

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Israeli plates: 7 or 8 digits, written plain ("1234567") or with dashes ("12-345-67", "123-45-678").
const PLATE = /\b(?:\d{7,8}|\d{2}-\d{3}-\d{2}|\d{3}-\d{2}-\d{3})\b/g;
// JWTs (access and refresh tokens) and "Bearer <anything>".
const JWT = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;

const SENSITIVE_HEADERS = new Set(["authorization", "cookie", "set-cookie", "x-api-key"]);

/** Masks emails, plates and tokens inside a piece of text. */
export function scrubText(text: string): string {
  return text
    .replace(BEARER, "Bearer [token]")
    .replace(JWT, "[token]")
    .replace(EMAIL, "[email]")
    .replace(PLATE, "[plate]");
}

/** Drops the query string and the fragment, then masks what is left (a plate can be in the path). */
export function scrubUrl(url: string): string {
  return scrubText(url.split(/[?#]/)[0]);
}

interface ScrubbableRequest {
  url?: string;
  headers?: Record<string, unknown>;
  cookies?: unknown;
  data?: unknown;
  query_string?: unknown;
}

interface ScrubbableBreadcrumb {
  message?: string;
  data?: Record<string, unknown>;
}

interface ScrubbableUser {
  id?: string | number;
  email?: string;
  username?: string;
  ip_address?: string | null;
}

/** The parts of a Sentry event that can carry personal data. Other fields pass through untouched. */
export interface ScrubbableEvent {
  message?: string;
  transaction?: string;
  request?: ScrubbableRequest;
  user?: ScrubbableUser;
  exception?: { values?: { value?: string }[] };
  breadcrumbs?: ScrubbableBreadcrumb[];
  extra?: Record<string, unknown>;
}

function scrubHeaders(headers: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (SENSITIVE_HEADERS.has(name.toLowerCase())) continue;
    clean[name] = typeof value === "string" ? scrubText(value) : value;
  }
  return clean;
}

function scrubBreadcrumb<B extends ScrubbableBreadcrumb>(crumb: B): B {
  const clean: B = { ...crumb };
  if (typeof clean.message === "string") clean.message = scrubText(clean.message);
  if (clean.data) {
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(clean.data)) {
      // Fetch and navigation breadcrumbs keep addresses under url / from / to.
      if (typeof value !== "string") data[key] = value;
      else
        data[key] =
          key === "url" || key === "from" || key === "to" ? scrubUrl(value) : scrubText(value);
    }
    clean.data = data;
  }
  return clean;
}

/**
 * Returns a copy of the event with:
 * - the Authorization header, cookies, the request body and the query string removed,
 * - the user reduced to its id (no email, name or IP address),
 * - emails, plates and tokens masked in messages, error texts, addresses and breadcrumbs,
 * - `extra` removed (free-form data that code may attach by mistake).
 * The input is not changed.
 */
export function scrubSentryEvent<E extends ScrubbableEvent>(event: E): E {
  const clean: E = { ...event };

  if (typeof clean.message === "string") clean.message = scrubText(clean.message);
  if (typeof clean.transaction === "string") clean.transaction = scrubUrl(clean.transaction);

  if (clean.request) {
    const request: ScrubbableRequest = { ...clean.request };
    delete request.cookies;
    delete request.data;
    delete request.query_string;
    if (typeof request.url === "string") request.url = scrubUrl(request.url);
    if (request.headers) request.headers = scrubHeaders(request.headers);
    clean.request = request;
  }

  if (clean.user) {
    clean.user = clean.user.id === undefined ? {} : { id: clean.user.id };
  }

  if (clean.exception?.values) {
    clean.exception = {
      ...clean.exception,
      values: clean.exception.values.map((entry) =>
        typeof entry.value === "string" ? { ...entry, value: scrubText(entry.value) } : entry,
      ),
    };
  }

  if (clean.breadcrumbs) clean.breadcrumbs = clean.breadcrumbs.map(scrubBreadcrumb);

  delete clean.extra;

  return clean;
}
