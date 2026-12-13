// Low-level fetch wrapper: JSON in, JSON out, typed errors. It knows nothing about the logged-in
// user. lib/api.ts adds the Authorization header and the refresh-and-retry on top of it.
const API_BASE = import.meta.env.VITE_API_URL ?? "/api";

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

/** The API answered with a non-2xx status. */
export class ApiError extends Error {
  readonly status: number;
  /**
   * The API's own `message` text, when it sent one. For telling two errors with the same status
   * apart in code. It is English and written for developers: never show it to the user.
   */
  readonly serverMessage: string | null;

  constructor(message: string, status: number, serverMessage: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.serverMessage = serverMessage;
  }
}

/** The request never got an answer (offline, server unreachable, blocked). */
export class NetworkError extends Error {
  constructor() {
    super("Network request failed");
    this.name = "NetworkError";
  }
}

interface RequestOptions {
  body?: unknown;
  accessToken?: string | null;
}

export async function sendRequest<T>(
  method: HttpMethod,
  path: string,
  { body, accessToken }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new NetworkError();
  }

  if (!res.ok) {
    throw new ApiError(
      `${method} ${path} failed: ${res.status}`,
      res.status,
      await readServerMessage(res),
    );
  }

  // 204 No Content (logout, delete) has no body, so there is nothing to parse.
  const text = res.status === 204 ? "" : await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Reads `{ "message": "..." }` from an error answer. Any other shape gives null. */
async function readServerMessage(res: Response): Promise<string | null> {
  try {
    const body: unknown = await res.json();
    if (typeof body === "object" && body !== null && "message" in body) {
      const { message } = body as { message: unknown };
      return typeof message === "string" ? message : null;
    }
  } catch {
    // Not JSON, or no body: there is no message to read.
  }
  return null;
}
