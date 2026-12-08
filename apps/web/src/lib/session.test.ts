import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SessionExpiredError,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  onSessionCleared,
  refreshTokens,
  setTokens,
} from "./session";

const REFRESH_KEY = "cmt.refreshToken";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("session", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps the access token in memory and the refresh token in sessionStorage only", () => {
    setTokens({ accessToken: "access-1", refreshToken: "refresh-1" });

    expect(getAccessToken()).toBe("access-1");
    expect(sessionStorage.getItem(REFRESH_KEY)).toBe("refresh-1");
    expect(sessionStorage.length).toBe(1);
  });

  it("parallel refreshes share one request and save BOTH new tokens", async () => {
    setTokens({ accessToken: "old-access", refreshToken: "old-refresh" });
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ accessToken: "new-access", refreshToken: "new-refresh" }));
    vi.stubGlobal("fetch", fetchMock);

    const [first, second] = await Promise.all([refreshTokens(), refreshTokens()]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
    expect(getAccessToken()).toBe("new-access");
    expect(getRefreshToken()).toBe("new-refresh");
    // The old refresh token is single use, so it is the one that must have been sent.
    const sentBody = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(sentBody).toEqual({ refreshToken: "old-refresh" });
  });

  it("can refresh again after the first refresh is done", async () => {
    setTokens({ accessToken: "a1", refreshToken: "r1" });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ accessToken: "a2", refreshToken: "r2" }))
      .mockResolvedValueOnce(jsonResponse({ accessToken: "a3", refreshToken: "r3" }));
    vi.stubGlobal("fetch", fetchMock);

    await refreshTokens();
    await refreshTokens();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getRefreshToken()).toBe("r3");
  });

  it("ends the session when the API rejects the refresh token (401)", async () => {
    setTokens({ accessToken: "a1", refreshToken: "r1" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ message: "no" }, 401)));
    const onCleared = vi.fn();
    const stopListening = onSessionCleared(onCleared);

    await expect(refreshTokens()).rejects.toBeInstanceOf(SessionExpiredError);

    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(onCleared).toHaveBeenCalledTimes(1);
    stopListening();
  });

  it("keeps the tokens when the server cannot be reached", async () => {
    setTokens({ accessToken: "a1", refreshToken: "r1" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(refreshTokens()).rejects.toThrow();

    expect(getRefreshToken()).toBe("r1");
  });

  it("has nothing to refresh without a refresh token, and does not call the server", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(refreshTokens()).rejects.toBeInstanceOf(SessionExpiredError);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clearTokens forgets both tokens", () => {
    setTokens({ accessToken: "a1", refreshToken: "r1" });

    clearTokens();

    expect(getAccessToken()).toBeNull();
    expect(sessionStorage.getItem(REFRESH_KEY)).toBeNull();
  });
});
