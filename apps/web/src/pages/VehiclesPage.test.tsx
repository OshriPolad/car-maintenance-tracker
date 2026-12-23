import type { DueStatus, ServiceTemplateItem, VehicleResponse } from "@cmt/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api";
import type { NextServicesData, ScheduledService } from "../lib/services";
import { renderWithProviders } from "../test/render";
import VehiclesPage from "./VehiclesPage";

const mocks = vi.hoisted(() => ({
  listVehicles: vi.fn(),
  updateVehicle: vi.fn(),
  getNextServices: vi.fn(),
}));

// Only the network calls are replaced. The error messages and the helpers stay real.
vi.mock("../lib/vehicles", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/vehicles")>();
  return { ...actual, listVehicles: mocks.listVehicles, updateVehicle: mocks.updateVehicle };
});
vi.mock("../lib/services", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/services")>();
  return { ...actual, getNextServices: mocks.getNextServices };
});

// Made-up test data, not real maintenance facts.
const VEHICLE_A: VehicleResponse = {
  id: "a",
  plate: "1234567",
  make: "Hyundai",
  model: "i20",
  year: 2019,
  vehicleType: "CAR",
  fuelType: "PETROL",
  currentKm: 67000,
  kmUpdatedAt: "2026-12-01T10:00:00.000Z",
  lastServiceKm: null,
  lastServiceDate: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

const VEHICLE_B: VehicleResponse = {
  ...VEHICLE_A,
  id: "b",
  plate: "7654321",
  make: "Toyota",
  model: "Corolla",
  year: 2020,
  fuelType: "HYBRID",
  currentKm: 30000,
};

const OIL_ITEM: ServiceTemplateItem = {
  id: "oil-change",
  name: "החלפת שמן מנוע ומסנן שמן",
  intervalKm: 15000,
  intervalMonths: 12,
  actions: ["החלפת שמן"],
  parts: [],
  cost: { independentMin: 449, independentMax: 650 },
};

const PLUGS_ITEM: ServiceTemplateItem = {
  id: "spark-plugs",
  name: "החלפת מצתים",
  intervalKm: 60000,
  intervalMonths: null,
  actions: ["החלפת מצתים"],
  parts: [],
};

function scheduled(
  item: ServiceTemplateItem,
  status: DueStatus,
  dueAtKm: number | null = 75000,
): ScheduledService {
  return {
    item,
    dueAtKm,
    dueAtDate: null,
    status,
    costMin: null,
    costMax: null,
    verified: false,
  };
}

function matched(...services: ScheduledService[]): NextServicesData {
  return { match: "matched", templateName: "דגם לדוגמה", scheduled: services, askGarage: [] };
}

const NO_TEMPLATE: NextServicesData = {
  match: "no-template",
  templateName: null,
  scheduled: [],
  askGarage: [],
};

/** Answers getNextServices by vehicle id. */
function nextServicesById(byId: Record<string, NextServicesData>) {
  mocks.getNextServices.mockImplementation((id: string) => {
    const data = byId[id];
    return data ? Promise.resolve(data) : Promise.reject(new ApiError("404", 404));
  });
}

function renderPage() {
  return renderWithProviders(<VehiclesPage />, {
    route: "/vehicles",
    auth: { status: "authenticated" },
  });
}

describe("VehiclesPage", () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset();
  });

  it("V1: shows the empty state, and no attention strip, when there are no vehicles", async () => {
    mocks.listVehicles.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("עדיין אין רכבים")).toBeTruthy();
    expect(screen.getByRole("link", { name: "הוספת הרכב הראשון" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "דורש טיפול" })).toBeNull();
  });

  it("V2: shows the next garage visit on the card and in the attention strip", async () => {
    mocks.listVehicles.mockResolvedValue([VEHICLE_A]);
    nextServicesById({
      a: matched(scheduled(OIL_ITEM, "due-soon"), scheduled(PLUGS_ITEM, "due-soon")),
    });
    renderPage();

    expect(await screen.findByText("הביקור הבא במוסך")).toBeTruthy();
    expect(screen.getByText("בקרוב")).toBeTruthy();
    expect(screen.getByText("ב-75,000 ק״מ · בעוד 8,000 ק״מ")).toBeTruthy();
    expect(screen.getByText("החלפת שמן מנוע ומסנן שמן · החלפת מצתים")).toBeTruthy();
    expect(screen.getByText("₪449–650")).toBeTruthy();
    expect(screen.getByText("לא כולל 1 טיפולים שעדיין אין לנו מחיר עבורם")).toBeTruthy();

    const strip = screen.getByRole("region", { name: "דורש טיפול" });
    expect(within(strip).getByText("Hyundai i20: הביקור הבא במוסך בעוד 8,000 ק״מ")).toBeTruthy();
  });

  it("V3: says there is no plan for a model without a template, and shows no strip", async () => {
    mocks.listVehicles.mockResolvedValue([VEHICLE_A]);
    nextServicesById({ a: NO_TEMPLATE });
    renderPage();

    expect(await screen.findByText("עדיין אין לנו תוכנית טיפולים לדגם הזה")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "דורש טיפול" })).toBeNull();
  });

  it("V4: shows an error on the card and loads again on retry", async () => {
    mocks.listVehicles.mockResolvedValue([VEHICLE_A]);
    mocks.getNextServices.mockRejectedValue(new ApiError("x", 500));
    renderPage();

    expect(await screen.findByText("לא הצלחנו לטעון את הטיפול הבא")).toBeTruthy();
    expect(mocks.getNextServices).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "נסו שוב" }));

    await waitFor(() => expect(mocks.getNextServices).toHaveBeenCalledTimes(2));
  });

  it("V5: shows the vehicle right away while its next visit is still loading", async () => {
    mocks.listVehicles.mockResolvedValue([VEHICLE_A]);
    mocks.getNextServices.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(await screen.findByText("טוען את הטיפול הבא…")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Hyundai i20" })).toBeTruthy();
  });

  it("V6: puts the vehicle that needs the garage first, and says how late it is", async () => {
    mocks.listVehicles.mockResolvedValue([VEHICLE_A, VEHICLE_B]);
    nextServicesById({
      a: matched(scheduled(OIL_ITEM, "ok")),
      b: matched(scheduled(OIL_ITEM, "overdue", 28000)),
    });
    renderPage();

    const strip = await screen.findByRole("region", { name: "דורש טיפול" });
    expect(
      within(strip).getByText("Toyota Corolla: הביקור הבא במוסך באיחור של 2,000 ק״מ"),
    ).toBeTruthy();
    expect(within(strip).queryByText(/^ועוד/)).toBeNull();
    await waitFor(() => {
      const headings = screen.getAllByRole("heading", { level: 2 });
      expect(headings[0]?.textContent).toBe("Toyota Corolla");
    });
  });

  it("V7: counts the other vehicles that need attention", async () => {
    mocks.listVehicles.mockResolvedValue([VEHICLE_A, VEHICLE_B]);
    nextServicesById({
      a: matched(scheduled(OIL_ITEM, "due-soon", 75000)),
      b: matched(scheduled(OIL_ITEM, "due-soon", 30500)),
    });
    renderPage();

    const strip = await screen.findByRole("region", { name: "דורש טיפול" });
    await waitFor(() => expect(within(strip).getByText("ועוד רכב אחד שדורש טיפול")).toBeTruthy());
  });

  it("V8: says there is no price estimate when the visit has none", async () => {
    mocks.listVehicles.mockResolvedValue([VEHICLE_A]);
    nextServicesById({ a: matched(scheduled(PLUGS_ITEM, "ok")) });
    renderPage();

    expect(await screen.findByText("אין עדיין הערכת מחיר לביקור הזה")).toBeTruthy();
    expect(screen.queryByText(/לא כולל/)).toBeNull();
  });

  it("V9: updates the mileage from the card", async () => {
    mocks.listVehicles.mockResolvedValue([VEHICLE_A]);
    nextServicesById({ a: matched(scheduled(OIL_ITEM, "ok")) });
    mocks.updateVehicle.mockResolvedValue({ ...VEHICLE_A, currentKm: 68000 });
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "עדכון קילומטראז׳" }));
    fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "68000" } });
    fireEvent.click(screen.getByRole("button", { name: "שמירה" }));

    await waitFor(() =>
      expect(mocks.updateVehicle).toHaveBeenCalledWith(
        "a",
        expect.objectContaining({ currentKm: 68000 }),
      ),
    );
    await waitFor(() => expect(screen.queryByLabelText("קילומטראז׳ נוכחי")).toBeNull());
  });

  it("V10: links to the vehicle page and to the add-vehicle page", async () => {
    mocks.listVehicles.mockResolvedValue([VEHICLE_A]);
    nextServicesById({ a: matched(scheduled(OIL_ITEM, "ok")) });
    renderPage();

    const name = await screen.findByRole("link", { name: "Hyundai i20" });
    expect(name.getAttribute("href")).toBe("/vehicles/a");
    expect(screen.getByRole("link", { name: "לכל הטיפולים של הרכב" }).getAttribute("href")).toBe(
      "/vehicles/a",
    );
    expect(screen.getByRole("link", { name: "הוספת רכב" }).getAttribute("href")).toBe(
      "/vehicles/new",
    );
  });
});
