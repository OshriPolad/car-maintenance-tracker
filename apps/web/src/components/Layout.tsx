import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router";
import { useAuth } from "./AuthProvider";

const NAV_ITEM_CLASSES = "rounded-md px-2 py-2 whitespace-nowrap sm:px-3";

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
        {/* Phone: the title and the user share the first row and the navigation gets its own row
            below, so the header never becomes wider than the screen. From `sm` up: one row. */}
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-1 px-3 py-2 sm:flex-nowrap sm:gap-2 sm:px-4">
          <Link to="/" className="shrink-0 text-base font-bold sm:text-lg">
            🚗 מעקב טיפולים
          </Link>

          <nav
            aria-label="ניווט ראשי"
            className="order-last flex w-full items-center gap-1 text-sm sm:order-none sm:w-auto"
          >
            {status === "authenticated" && (
              <>
                <NavLink to="/vehicles" className={navClasses}>
                  הרכבים שלי
                </NavLink>
                <NavLink to="/settings" className={navClasses}>
                  תזכורות
                </NavLink>
              </>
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

          {status === "authenticated" && user && (
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span
                dir="ltr"
                title={user.email}
                className="hidden max-w-40 truncate text-slate-300 sm:inline"
              >
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                className="min-h-10 shrink-0 rounded-md border border-white/30 px-2 whitespace-nowrap hover:bg-white/10 disabled:opacity-60 sm:px-3"
              >
                {signingOut ? "מתנתק…" : "התנתקות"}
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-4xl p-4">
        <Outlet />
      </main>
    </div>
  );
}
