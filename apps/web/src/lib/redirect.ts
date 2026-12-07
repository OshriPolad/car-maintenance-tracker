/**
 * Where to go after login. ProtectedRoute sends the user to /login with `state.from` set to the
 * page they wanted. Only an in-app path is accepted, so a crafted state can never leave the site.
 */
export function getRedirectTarget(state: unknown): string {
  const from = (state as { from?: { pathname?: unknown; search?: unknown } } | null)?.from;
  const pathname = from?.pathname;
  if (typeof pathname === "string" && pathname.startsWith("/") && !pathname.startsWith("//")) {
    return pathname + (typeof from?.search === "string" ? from.search : "");
  }
  return "/vehicles";
}
