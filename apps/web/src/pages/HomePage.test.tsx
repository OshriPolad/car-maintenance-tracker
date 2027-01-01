import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../test/render";
import HomePage from "./HomePage";

describe("HomePage", () => {
  it("H1: shows the landing page to a logged-out user, without the system status box", () => {
    renderWithProviders(<HomePage />, { route: "/", auth: { status: "anonymous" } });

    expect(screen.getByRole("heading", { name: "מעקב טיפולים לרכב ולאופנוע" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "הרשמה" }).getAttribute("href")).toBe("/register");
    expect(screen.getByRole("link", { name: "התחברות" }).getAttribute("href")).toBe("/login");
    expect(screen.queryByText("System status")).toBeNull();
    expect(screen.getByRole("link", { name: "איך אנחנו מעריכים?" }).getAttribute("href")).toBe(
      "/estimates",
    );
  });

  it("H2: sends a logged-in user to the dashboard", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/vehicles" element={<p>לוח הרכבים</p>} />
      </Routes>,
      { route: "/", auth: { status: "authenticated" } },
    );

    expect(await screen.findByText("לוח הרכבים")).toBeTruthy();
  });

  it("H3: waits while the session is loading, without showing the landing page", () => {
    renderWithProviders(<HomePage />, { route: "/", auth: { status: "loading" } });

    expect(screen.getByText("טוען…")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "הרשמה" })).toBeNull();
  });
});
