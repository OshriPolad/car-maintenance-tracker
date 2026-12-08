import type { AuthTokens, RefreshRequest } from "@cmt/shared";
import { ApiError, sendRequest } from "./http";

// Token rules (see apps/api/src/auth/README.md, "Frontend usage"):
// - the ACCESS token lives in memory only (never in localStorage),
// - the REFRESH token lives in sessionStorage, so a page reload keeps the user logged in,
// - a refresh token works ONCE: every refresh must replace both tokens,
// - only one refresh may run at a time; requests that need it wait for the same one.

const REFRESH_TOKEN_KEY = "cmt.refreshToken";

let accessToken: string | null = null;
// Fallback for browsers that block sessionStorage: the session then lasts until the page closes.
let refreshTokenInMemory: string | null = null;
let refreshInFlight: Promise<AuthTokens> | null = null;
const clearListeners = new Set<() => void>();

/** The refresh token is missing, expired, already used or revoked: the user must log in again. */
export class SessionExpiredError extends Error {
  constructor() {
    super("Session expired");
    this.name = "SessionExpiredError";
  }
}

function readStoredRefreshToken(): string | null {
  try {
    return sessionStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStoredRefreshToken(token: string | null): void {
  try {
    if (token === null) {
      sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    } else {
      sessionStorage.setItem(REFRESH_TOKEN_KEY, token);
    }
  } catch {
    // Storage is blocked (for example a private window). The in-memory copy is used instead.
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): string | null {
  return readStoredRefreshToken() ?? refreshTokenInMemory;
}

/** True when a refresh token is stored, so a page load can try to restore the session. */
export function hasStoredSession(): boolean {
  return getRefreshToken() !== null;
}

/** Keeps a new token pair. Call it after login, register and every refresh. */
export function setTokens(tokens: AuthTokens): void {
  accessToken = tokens.accessToken;
  refreshTokenInMemory = tokens.refreshToken;
  writeStoredRefreshToken(tokens.refreshToken);
}

/** Forgets both tokens and tells the listeners (the AuthProvider) that the session is over. */
export function clearTokens(): void {
  accessToken = null;
  refreshTokenInMemory = null;
  writeStoredRefreshToken(null);
  for (const listener of clearListeners) listener();
}

/** Runs `listener` whenever the tokens are cleared. Returns a function that stops listening. */
export function onSessionCleared(listener: () => void): () => void {
  clearListeners.add(listener);
  return () => {
    clearListeners.delete(listener);
  };
}

async function requestNewTokens(): Promise<AuthTokens> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    clearTokens();
    throw new SessionExpiredError();
  }

  try {
    const tokens = await sendRequest<AuthTokens>("POST", "/auth/refresh", {
      body: { refreshToken } satisfies RefreshRequest,
    });
    setTokens(tokens);
    return tokens;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      // Invalid, expired, already used or revoked: this session cannot be saved.
      clearTokens();
      throw new SessionExpiredError();
    }
    // Server unreachable, too many requests, server error: keep the tokens so a retry can work.
    throw error;
  }
}

/** Trades the refresh token for a new token pair. Parallel calls share one request. */
export function refreshTokens(): Promise<AuthTokens> {
  if (!refreshInFlight) {
    refreshInFlight = requestNewTokens().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}
