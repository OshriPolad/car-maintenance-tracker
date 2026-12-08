// Low-level fetch wrapper: JSON in, JSON out, typed errors. It knows nothing about the logged-in
// user. lib/api.ts adds the Authorization header and the refresh-and-retry on top of it.
const API_BASE = import.meta.env.VITE_API_URL ?? "/api";

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

/** The API answered with a non-2xx status. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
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
    throw new ApiError(`${method} ${path} failed: ${res.status}`, res.status);
  }

  // 204 No Content (logout, delete) has no body, so there is nothing to parse.
  const text = res.status === 204 ? "" : await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
