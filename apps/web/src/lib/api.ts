import { ApiError, sendRequest, type HttpMethod } from "./http";
import { getAccessToken, refreshTokens } from "./session";

// What the rest of the app uses to talk to the NestJS API. All requests go to /api (proxied in
// development, VITE_API_URL in production). Logged-in requests send the access token; when the
// API answers 401 the token is refreshed once and the request is repeated.
export { ApiError, NetworkError } from "./http";

interface ApiOptions {
  /** Use false for endpoints that need no login (login, register, logout). Default: true. */
  auth?: boolean;
}

async function request<T>(
  method: HttpMethod,
  path: string,
  body: unknown,
  auth: boolean,
): Promise<T> {
  if (!auth) return sendRequest<T>(method, path, { body });

  const tokenUsed = getAccessToken();
  try {
    return await sendRequest<T>(method, path, { body, accessToken: tokenUsed });
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) throw error;
  }

  // 401: the access token is missing or expired. If another request has already refreshed it
  // while this one was waiting, use that token. Otherwise refresh (shared with parallel requests).
  const current = getAccessToken();
  const freshToken =
    current !== null && current !== tokenUsed ? current : (await refreshTokens()).accessToken;
  return sendRequest<T>(method, path, { body, accessToken: freshToken });
}

export function apiGet<T>(path: string, options: ApiOptions = {}): Promise<T> {
  return request<T>("GET", path, undefined, options.auth ?? true);
}

export function apiPost<T>(path: string, body: unknown, options: ApiOptions = {}): Promise<T> {
  return request<T>("POST", path, body, options.auth ?? true);
}

export function apiPatch<T>(path: string, body: unknown, options: ApiOptions = {}): Promise<T> {
  return request<T>("PATCH", path, body, options.auth ?? true);
}

/** For DELETE endpoints, which answer 204 with no body: the result is `undefined`. */
export function apiDelete(path: string, options: ApiOptions = {}): Promise<void> {
  return request<void>("DELETE", path, undefined, options.auth ?? true);
}
