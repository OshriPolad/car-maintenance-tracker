import { Navigate, Outlet, useLocation } from "react-router";
import { getRedirectTarget } from "../lib/redirect";
import { useAuth } from "./AuthProvider";

/**
 * Login and register pages. A logged-in user has no business here, so they are sent on: back to
 * the page that asked for a login, or to /vehicles. This is also what moves the user forward right
 * after a successful login.
 */
export default function GuestRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <p className="text-slate-600">טוען…</p>;
  if (status === "authenticated") {
    return <Navigate to={getRedirectTarget(location.state)} replace />;
  }
  return <Outlet />;
}
