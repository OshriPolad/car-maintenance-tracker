import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../test/render";
import EstimatesPage from "./EstimatesPage";

describe("EstimatesPage", () => {
  it("E1: explains intervals, price and what is not included, to a logged-out user", () => {
    renderWithProviders(<EstimatesPage />, { route: "/estimates" });

    expect(
      screen.getByRole("heading", { level: 1, name: "איך אנחנו מעריכים מועדי טיפול ומחירים" }),
    ).toBeTruthy();
    for (const name of [
      "מאיפה מגיעים מועדי הטיפולים",
      "איך מחושב המחיר",
      "מה ההערכה לא כוללת",
      "מה קובע בפועל",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeTruthy();
    }
  });

  it("E2: shows the two hourly rates used for the estimate", () => {
    renderWithProviders(<EstimatesPage />, { route: "/estimates" });

    expect(screen.getByText("300–400 ₪")).toBeTruthy();
    expect(screen.getByText("450–600 ₪")).toBeTruthy();
  });

  it("E3: links back to the home page", () => {
    renderWithProviders(<EstimatesPage />, { route: "/estimates" });

    expect(screen.getByRole("link", { name: "חזרה לדף הבית" }).getAttribute("href")).toBe("/");
  });
});
