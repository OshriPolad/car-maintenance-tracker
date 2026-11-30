import { Link, NavLink, Outlet } from "react-router";

const NAV_LINKS = [
  { to: "/", label: "בית" },
  { to: "/vehicles", label: "הרכבים שלי" },
  { to: "/login", label: "התחברות" },
  { to: "/register", label: "הרשמה" },
];

/** Page frame shared by every route: header with navigation + the page itself. */
export default function Layout() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white">
        <div className="mx-auto flex max-w-4xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <Link to="/" className="text-lg font-bold">
            🚗 מעקב טיפולים
          </Link>
          <nav aria-label="ניווט ראשי" className="flex flex-wrap gap-1 text-sm">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 ${isActive ? "bg-white/20 font-semibold" : "hover:bg-white/10"}`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-4xl p-4">
        <Outlet />
      </main>
    </div>
  );
}
