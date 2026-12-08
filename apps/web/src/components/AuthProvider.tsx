import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AuthTokens, MeResponse } from "@cmt/shared";
import { authApi } from "../lib/auth";
import {
  clearTokens,
  getRefreshToken,
  hasStoredSession,
  onSessionCleared,
  refreshTokens,
  setTokens,
} from "../lib/session";

/** loading: restoring the session after a page load. */
export type AuthStatus = "loading" | "authenticated" | "anonymous";

export interface AuthContextValue {
  status: AuthStatus;
  /** The logged-in user (GET /users/me), or null. */
  user: MeResponse | null;
  /** Call after login or register: keeps the tokens and loads the user. Throws if that fails. */
  signIn: (tokens: AuthTokens) => Promise<void>;
  /** Revokes the session on the server, then forgets both tokens. */
  signOut: () => Promise<void>;
}

// Exported so tests can provide a fake value.
export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>(() =>
    hasStoredSession() ? "loading" : "anonymous",
  );
  const [user, setUser] = useState<MeResponse | null>(null);

  // Page load: if a refresh token is stored, trade it for a new token pair and load the user.
  // (React runs this effect twice in development; both runs share one refresh request.)
  useEffect(() => {
    if (!hasStoredSession()) return undefined;

    let cancelled = false;
    refreshTokens()
      .then(() => authApi.me())
      .then((me) => {
        if (cancelled) return;
        setUser(me);
        setStatus("authenticated");
      })
      .catch(() => {
        if (!cancelled) setStatus("anonymous");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // The tokens were cleared (logout, or a refresh that failed): forget the user and cached data.
  useEffect(
    () =>
      onSessionCleared(() => {
        setUser(null);
        setStatus("anonymous");
        queryClient.clear();
      }),
    [queryClient],
  );

  async function signIn(tokens: AuthTokens): Promise<void> {
    setTokens(tokens);
    try {
      const me = await authApi.me();
      setUser(me);
      setStatus("authenticated");
    } catch (error) {
      clearTokens();
      throw error;
    }
  }

  async function signOut(): Promise<void> {
    const refreshToken = getRefreshToken();
    try {
      if (refreshToken) await authApi.logout(refreshToken);
    } catch {
      // The server cannot be reached. The user still leaves on this device.
    } finally {
      clearTokens();
    }
  }

  return (
    <AuthContext.Provider value={{ status, user, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
