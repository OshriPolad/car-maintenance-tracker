import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router";
import { useAuth } from "./AuthProvider";

const NAV_ITEM_CLASSES = "rounded-md px-3 py-2";

function navClasses({ isActive }: { isActive: boolean }): string {
  return `${NAV_ITEM_CLASSES} ${isActive ? "bg-white/20 font-semibold" : "hover:bg-white/10"}`;
}

/** Page frame shared by every route: header with navigation and the user, then the page itself. */
export default function Layout() {
  const { status, user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <Link to="/" className="shrink-0 text-lg font-bold">
            🚗 מעקב טיפולים
          </Link>

          {status === "authenticated" && user && (
            <div className="flex min-w-0 items-center gap-2 text-sm sm:order-3">
              <span dir="ltr" title={user.email} className="max-w-40 truncate text-slate-300">
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                className="min-h-10 shrink-0 rounded-md border border-white/30 px-3 hover:bg-white/10 disabled:opacity-60"
              >
                {signingOut ? "מתנתק…" : "התנתקות"}
              </button>
            </div>
          )}

          <nav aria-label="ניווט ראשי" className="flex w-full flex-wrap gap-1 text-sm sm:w-auto">
            <NavLink to="/" end className={navClasses}>
              בית
            </NavLink>
            {status === "authenticated" && (
              <NavLink to="/vehicles" className={navClasses}>
                הרכבים שלי
              </NavLink>
            )}
            {status === "anonymous" && (
              <>
                <NavLink to="/login" className={navClasses}>
                  התחברות
                </NavLink>
                <NavLink to="/register" className={navClasses}>
                  הרשמה
                </NavLink>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-4xl p-4">
        <Outlet />
      </main>
    </div>
  );
}
