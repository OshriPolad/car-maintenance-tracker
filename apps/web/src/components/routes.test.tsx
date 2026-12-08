import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../test/render";
import GuestRoute from "./GuestRoute";
import ProtectedRoute from "./ProtectedRoute";

function renderRoutes(route: string, status: "loading" | "authenticated" | "anonymous") {
  renderWithProviders(
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route path="/vehicles" element={<p>רשימת הרכבים</p>} />
      </Route>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<p>טופס התחברות</p>} />
      </Route>
    </Routes>,
    { route, auth: { status } },
  );
}

describe("ProtectedRoute", () => {
  it("sends a logged-out user from /vehicles to /login", async () => {
    renderRoutes("/vehicles", "anonymous");

    expect(await screen.findByText("טופס התחברות")).toBeTruthy();
    expect(screen.queryByText("רשימת הרכבים")).toBeNull();
  });

  it("shows the page to a logged-in user", () => {
    renderRoutes("/vehicles", "authenticated");

    expect(screen.getByText("רשימת הרכבים")).toBeTruthy();
  });

  it("waits while the session is being restored, without redirecting", () => {
    renderRoutes("/vehicles", "loading");

    expect(screen.getByText("טוען…")).toBeTruthy();
    expect(screen.queryByText("טופס התחברות")).toBeNull();
  });
});

describe("GuestRoute", () => {
  it("shows the login page to a logged-out user", () => {
    renderRoutes("/login", "anonymous");

    expect(screen.getByText("טופס התחברות")).toBeTruthy();
  });

  it("sends a logged-in user from /login to /vehicles", async () => {
    renderRoutes("/login", "authenticated");

    expect(await screen.findByText("רשימת הרכבים")).toBeTruthy();
  });
});
