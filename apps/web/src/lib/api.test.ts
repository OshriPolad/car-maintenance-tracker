import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiGet, apiPost } from "./api";
import { SessionExpiredError, getAccessToken, setTokens } from "./session";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Fakes the API: `handler` gets the path and the access token that was sent. */
function fakeApi(handler: (path: string, token: string | null) => Response) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const token = headers.Authorization?.replace("Bearer ", "") ?? null;
    // The path after the API base (/api in dev and tests, VITE_API_URL otherwise).
    const path = String(input).split("/api").pop() ?? "";
    return Promise.resolve(handler(path, token));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function callsTo(fetchMock: ReturnType<typeof fakeApi>, path: string): number {
  return fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path)).length;
}

describe("api", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns undefined for an empty 204 answer (logout)", async () => {
    fakeApi(() => new Response(null, { status: 204 }));

    await expect(apiPost("/auth/logout", { refreshToken: "r" }, { auth: false })).resolves.toBe(
      undefined,
    );
  });

  it("sends the access token", async () => {
    setTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
    const seenTokens: (string | null)[] = [];
    fakeApi((_path, token) => {
      seenTokens.push(token);
      return jsonResponse([]);
    });

    await apiGet("/vehicles");

    expect(seenTokens).toEqual(["access-1"]);
  });

  it("does not send a token to login, register and logout", async () => {
    setTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
    const seenTokens: (string | null)[] = [];
    fakeApi((_path, token) => {
      seenTokens.push(token);
      return jsonResponse({});
    });

    await apiPost("/auth/login", { email: "a@b.co", password: "12345678" }, { auth: false });

    expect(seenTokens).toEqual([null]);
  });

  it("on 401 refreshes the tokens once and repeats the request with the new token", async () => {
    setTokens({ accessToken: "old-access", refreshToken: "old-refresh" });
    const fetchMock = fakeApi((path, token) => {
      if (path === "/auth/refresh") {
        return jsonResponse({ accessToken: "new-access", refreshToken: "new-refresh" });
      }
      return token === "new-access" ? jsonResponse([{ id: "v1" }]) : jsonResponse({}, 401);
    });

    await expect(apiGet("/vehicles")).resolves.toEqual([{ id: "v1" }]);

    expect(callsTo(fetchMock, "/auth/refresh")).toBe(1);
    expect(callsTo(fetchMock, "/vehicles")).toBe(2);
    expect(getAccessToken()).toBe("new-access");
  });

  it("several requests that get 401 together cause only ONE refresh", async () => {
    setTokens({ accessToken: "old-access", refreshToken: "old-refresh" });
    const fetchMock = fakeApi((path, token) => {
      if (path === "/auth/refresh") {
        return jsonResponse({ accessToken: "new-access", refreshToken: "new-refresh" });
      }
      return token === "new-access" ? jsonResponse({ ok: true }) : jsonResponse({}, 401);
    });

    const results = await Promise.all([
      apiGet("/vehicles"),
      apiGet("/users/me"),
      apiGet("/vehicles/lookup/1234567"),
    ]);

    expect(results).toHaveLength(3);
    expect(callsTo(fetchMock, "/auth/refresh")).toBe(1);
  });

  it("gives up and ends the session when the refresh token is rejected", async () => {
    setTokens({ accessToken: "old-access", refreshToken: "old-refresh" });
    fakeApi(() => jsonResponse({}, 401));

    await expect(apiGet("/vehicles")).rejects.toBeInstanceOf(SessionExpiredError);

    expect(getAccessToken()).toBeNull();
  });

  it("does not try to refresh when login itself answers 401 (wrong password)", async () => {
    const fetchMock = fakeApi(() => jsonResponse({ message: "Invalid email or password" }, 401));

    await expect(
      apiPost("/auth/login", { email: "a@b.co", password: "12345678" }, { auth: false }),
    ).rejects.toMatchObject({ status: 401, serverMessage: "Invalid email or password" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not repeat errors other than 401", async () => {
    setTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
    const fetchMock = fakeApi(() => jsonResponse({}, 404));

    await expect(apiGet("/vehicles/lookup/1234567")).rejects.toBeInstanceOf(ApiError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
