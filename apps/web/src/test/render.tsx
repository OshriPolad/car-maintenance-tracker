import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AuthContext, type AuthContextValue } from "../components/AuthProvider";

interface RenderOptions {
  /** The URL the test starts on. */
  route?: string;
  /** Overrides for the fake logged-out session. */
  auth?: Partial<AuthContextValue>;
}

/** Renders `ui` with React Query, a router and a fake (by default logged-out) session. */
export function renderWithProviders(ui: ReactElement, { route = "/", auth }: RenderOptions = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const session: AuthContextValue = {
    status: "anonymous",
    user: null,
    signIn: () => Promise.resolve(),
    signOut: () => Promise.resolve(),
    ...auth,
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={session}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}
