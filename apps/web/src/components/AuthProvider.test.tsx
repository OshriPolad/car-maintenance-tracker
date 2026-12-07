import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, getRefreshToken, setTokens } from "../lib/session";
import { AuthProvider, useAuth } from "./AuthProvider";

const ME = {
  id: "u1",
  email: "lior@example.com",
  role: "PRIVATE",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Shows the session state, and a logout button. */
function Probe() {
  const { status, user, signOut } = useAuth();
  return (
    <div>
      <p>status: {status}</p>
      <p>email: {user?.email ?? "none"}</p>
      <button onClick={() => void signOut()}>logout</button>
    </div>
  );
}

function renderProvider() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("AuthProvider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts logged out, without calling the server, when no refresh token is stored", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderProvider();

    expect(screen.getByText("status: anonymous")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("restores the session after a page load, using the stored refresh token once", async () => {
    sessionStorage.setItem("cmt.refreshToken", "stored-refresh");
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        return Promise.resolve(
          jsonResponse({ accessToken: "new-access", refreshToken: "new-refresh" }),
        );
      }
      return Promise.resolve(jsonResponse(ME));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderProvider();

    expect(screen.getByText("status: loading")).toBeTruthy();
    expect(await screen.findByText("status: authenticated")).toBeTruthy();
    expect(screen.getByText("email: lior@example.com")).toBeTruthy();
    // Both tokens were replaced, as the single-use rotation requires.
    expect(getAccessToken()).toBe("new-access");
    expect(getRefreshToken()).toBe("new-refresh");
    const refreshCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/refresh"));
    expect(refreshCalls).toHaveLength(1);
  });

  it("ends up logged out when the stored refresh token is no longer valid", async () => {
    sessionStorage.setItem("cmt.refreshToken", "expired-refresh");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({}, 401)));

    renderProvider();

    expect(await screen.findByText("status: anonymous")).toBeTruthy();
    expect(getRefreshToken()).toBeNull();
  });

  it("logout tells the API, then forgets both tokens and the user", async () => {
    setTokens({ accessToken: "access", refreshToken: "refresh" });
    // A stored refresh token means the provider restores the session on mount.
    const fetchMock = vi.fn((input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        return Promise.resolve(jsonResponse({ accessToken: "a2", refreshToken: "r2" }));
      }
      if (url.endsWith("/auth/logout")) return Promise.resolve(new Response(null, { status: 204 }));
      return Promise.resolve(jsonResponse(ME));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderProvider();
    await screen.findByText("status: authenticated");

    fireEvent.click(screen.getByRole("button", { name: "logout" }));

    expect(await screen.findByText("status: anonymous")).toBeTruthy();
    expect(screen.getByText("email: none")).toBeTruthy();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    const logoutCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/auth/logout"));
    expect(JSON.parse(logoutCall?.[1]?.body as string)).toEqual({ refreshToken: "r2" });
  });
});
