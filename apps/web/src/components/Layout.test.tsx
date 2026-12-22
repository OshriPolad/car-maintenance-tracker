import type { MeResponse } from "@cmt/shared";
import { screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../test/render";
import type { AuthContextValue } from "./AuthProvider";
import Layout from "./Layout";

const USER: MeResponse = {
  id: "u1",
  email: "driver@example.com",
  role: "PRIVATE",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

function renderLayout(auth: Partial<AuthContextValue>) {
  renderWithProviders(
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<p>תוכן הדף</p>} />
      </Route>
    </Routes>,
    { route: "/", auth },
  );
  return within(screen.getByRole("navigation", { name: "ניווט ראשי" }));
}

describe("Layout", () => {
  it("L1: a logged-out user sees login and register, and no home link or logout", () => {
    const nav = renderLayout({ status: "anonymous" });

    expect(nav.getByRole("link", { name: "התחברות" })).toBeTruthy();
    expect(nav.getByRole("link", { name: "הרשמה" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "בית" })).toBeNull();
    expect(screen.queryByRole("button", { name: "התנתקות" })).toBeNull();
  });

  it("L2: a logged-in user sees my vehicles and logout, and the email is hidden on a phone", () => {
    const nav = renderLayout({ status: "authenticated", user: USER });

    expect(nav.getByRole("link", { name: "הרכבים שלי" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "בית" })).toBeNull();
    expect(screen.getByRole("button", { name: "התנתקות" })).toBeTruthy();
    expect(screen.getByText("driver@example.com").classList.contains("hidden")).toBe(true);
  });

  it("L3: shows no links while the session is loading", () => {
    const nav = renderLayout({ status: "loading" });

    expect(nav.queryAllByRole("link")).toHaveLength(0);
  });
});
