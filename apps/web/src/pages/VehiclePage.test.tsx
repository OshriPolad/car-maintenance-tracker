import type { ServiceRecordResponse, VehicleResponse } from "@cmt/shared";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api";
import type { NextServicesData, ScheduledService } from "../lib/services";
import { todayIso } from "../lib/validation";
import { renderWithProviders } from "../test/render";
import VehiclePage from "./VehiclePage";

const mocks = vi.hoisted(() => ({
  getVehicle: vi.fn(),
  updateVehicle: vi.fn(),
  deleteVehicle: vi.fn(),
  getNextServices: vi.fn(),
  listServiceRecords: vi.fn(),
  createServiceRecords: vi.fn(),
  deleteServiceRecord: vi.fn(),
}));

// Only the network calls are replaced. The error messages and the helpers stay real.
vi.mock("../lib/vehicles", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/vehicles")>();
  return {
    ...actual,
    getVehicle: mocks.getVehicle,
    updateVehicle: mocks.updateVehicle,
    deleteVehicle: mocks.deleteVehicle,
  };
});
vi.mock("../lib/services", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/services")>();
  return {
    ...actual,
    getNextServices: mocks.getNextServices,
    listServiceRecords: mocks.listServiceRecords,
    createServiceRecords: mocks.createServiceRecords,
    deleteServiceRecord: mocks.deleteServiceRecord,
  };
});

const VEHICLE: VehicleResponse = {
  id: "v1",
  plate: "22012602",
  make: "טויוטה צרפת",
  model: "YARIS",
  year: 2020,
  vehicleType: "CAR",
  fuelType: "PETROL",
  currentKm: 85000,
  kmUpdatedAt: "2026-12-01T10:00:00.000Z",
  lastServiceKm: 70000,
  lastServiceDate: "2026-03-01",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

// Made-up test data, not real maintenance facts.
const OIL: ScheduledService = {
  item: {
    id: "oil",
    name: "החלפת שמן",
    intervalKm: 15000,
    intervalMonths: 12,
    actions: ["החלפת שמן"],
    parts: [{ name: "שמן מנוע", quantity: 4, unit: "ליטר" }],
    cost: { independentMin: 250, independentMax: 400, authorizedMin: 450, authorizedMax: 700 },
  },
  dueAtKm: 83000,
  dueAtDate: "2027-03-01",
  status: "overdue",
  costMin: null,
  costMax: null,
  verified: false,
};

const AIR: ScheduledService = {
  item: {
    id: "air",
    name: "החלפת מסנן אוויר",
    intervalKm: 30000,
    intervalMonths: null,
    actions: ["החלפת מסנן אוויר"],
    parts: [],
  },
  dueAtKm: 93000,
  dueAtDate: null,
  status: "ok",
  costMin: null,
  costMax: null,
  verified: true,
};

function nextServices(overrides: Partial<NextServicesData> = {}): NextServicesData {
  return {
    match: "matched",
    templateName: "דגם לדוגמה",
    scheduled: [AIR, OIL],
    askGarage: [],
    ...overrides,
  };
}

function record(id: string, serviceKey: string, date: string, km: number, cost: number | null) {
  const created: ServiceRecordResponse = {
    id,
    serviceKey,
    date,
    km,
    cost,
    notes: null,
    createdAt: "2026-12-13T10:00:00.000Z",
  };
  return created;
}

function renderPage() {
  renderWithProviders(
    <Routes>
      <Route path="/vehicles/:id" element={<VehiclePage />} />
      <Route path="/vehicles" element={<p>רשימת הרכבים</p>} />
    </Routes>,
    { route: "/vehicles/v1" },
  );
}

describe("VehiclePage", () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset();
    mocks.getVehicle.mockResolvedValue(VEHICLE);
    mocks.getNextServices.mockResolvedValue(nextServices());
    mocks.listServiceRecords.mockResolvedValue([]);
  });

  it("shows the vehicle with its plate and current km", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: /טויוטה צרפת YARIS/ })).toBeTruthy();
    expect(screen.getByText("220-12-602")).toBeTruthy();
    expect(screen.getByText("85,000 ק״מ")).toBeTruthy();
  });

  it("says when the vehicle is not found (404)", async () => {
    mocks.getVehicle.mockRejectedValue(new ApiError("404", 404));
    renderPage();

    expect(await screen.findByText(/הרכב לא נמצא/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "חזרה לרכבים שלי" })).toBeTruthy();
  });

  describe("next services", () => {
    it("lists the most urgent service first and says how late it is", async () => {
      renderPage();

      await screen.findByText("החלפת שמן", { selector: "h3" });
      const names = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
      expect(names).toEqual(["החלפת שמן", "החלפת מסנן אוויר"]);
      expect(screen.getByText(/באיחור של 2,000 ק״מ/)).toBeTruthy();
      expect(screen.getByText(/בעוד 8,000 ק״מ/)).toBeTruthy();
    });

    it("marks an unverified service as an estimate and explains it under the list", async () => {
      renderPage();

      await screen.findByText("החלפת שמן", { selector: "h3" });
      expect(screen.getAllByText("הערכה").length).toBeGreaterThan(0);
      expect(screen.getByText("הנתונים הם הערכה ולא אומתו מול ספר הטיפולים של הרכב")).toBeTruthy();
    });

    it("says the timing was checked against the booklet when everything is verified", async () => {
      mocks.getNextServices.mockResolvedValue(nextServices({ scheduled: [AIR] }));
      renderPage();

      await screen.findByText("החלפת מסנן אוויר", { selector: "h3" });
      expect(screen.getByText("אומת מול ספר הרכב")).toBeTruthy();
      // AIR has no parts and no price, so nothing on its card is an estimate.
      expect(screen.queryByText("הערכה")).toBeNull();
      expect(screen.queryByText(/לא אומתו/)).toBeNull();
      expect(
        screen.getByText("מועדי הטיפולים אומתו מול ספר הטיפולים של הרכב. המחירים הם הערכה"),
      ).toBeTruthy();
    });

    it("keeps the estimate label on the prices of a verified service", async () => {
      // A booklet confirms the interval, never the price.
      mocks.getNextServices.mockResolvedValue(
        nextServices({ scheduled: [{ ...OIL, verified: true }] }),
      );
      renderPage();

      await screen.findByText("החלפת שמן", { selector: "h3" });
      expect(screen.getByText("אומת מול ספר הרכב")).toBeTruthy();
      // Exactly one label: on the price breakdown, not on the timing.
      expect(screen.getAllByText("הערכה")).toHaveLength(1);
    });

    it("shows the prices for an independent and an authorized garage", async () => {
      mocks.getNextServices.mockResolvedValue(nextServices({ scheduled: [OIL] }));
      renderPage();

      expect(await screen.findByText("₪250–400")).toBeTruthy();
      expect(screen.getByText("₪450–700")).toBeTruthy();
      expect(screen.getByText("סה״כ במוסך עצמאי")).toBeTruthy();
      expect(screen.getByText("סה״כ במוסך מורשה")).toBeTruthy();
    });

    it("breaks the price down: every part, the work, and the totals", async () => {
      mocks.getNextServices.mockResolvedValue(
        nextServices({
          scheduled: [
            {
              ...OIL,
              item: {
                ...OIL.item,
                parts: [
                  { name: "שמן מנוע", quantity: 4, unit: "ליטר", totalMin: 79, totalMax: 129 },
                  // Shelf price only: we do not know if it is per plug or per set.
                  { name: "מצת", quantity: 4, unit: "יחידה", priceMin: 74, priceMax: 225 },
                  { name: "אטם", quantity: 1, unit: "יחידה" },
                ],
                cost: {
                  partsMin: 129,
                  partsMax: 214,
                  independentMin: 369,
                  independentMax: 654,
                  authorizedMin: 489,
                  authorizedMax: 874,
                },
              },
            },
          ],
        }),
      );
      renderPage();

      // Parts: the price for the needed quantity, a shelf price with its label, and a missing one.
      expect(await screen.findByText("₪79–129")).toBeTruthy();
      expect(screen.getByText("₪74–225")).toBeTruthy();
      expect(screen.getByText("(מחיר מדף)")).toBeTruthy();
      expect(screen.getByText("אין עדיין מחיר")).toBeTruthy();
      // Work = garage total minus parts.
      expect(screen.getByText("עבודה (משוער) · מוסך עצמאי")).toBeTruthy();
      expect(screen.getByText("₪240–440")).toBeTruthy();
      expect(screen.getByText("עבודה (משוער) · מוסך מורשה")).toBeTruthy();
      expect(screen.getByText("₪360–660")).toBeTruthy();
      // Totals.
      expect(screen.getByText("₪369–654")).toBeTruthy();
      expect(screen.getByText("₪489–874")).toBeTruthy();
    });

    it("groups services due at the same km into one garage visit with a total", async () => {
      const plugs: ScheduledService = {
        ...AIR,
        item: {
          ...AIR.item,
          id: "plugs",
          name: "החלפת מצתים",
          cost: {
            independentMin: 100,
            independentMax: 200,
            authorizedMin: 150,
            authorizedMax: 300,
          },
        },
        dueAtKm: OIL.dueAtKm,
      };
      const belt: ScheduledService = {
        ...AIR,
        item: { ...AIR.item, id: "belt", name: "בדיקת רצועה", cost: null },
        dueAtKm: OIL.dueAtKm,
      };
      mocks.getNextServices.mockResolvedValue(nextServices({ scheduled: [OIL, plugs, belt, AIR] }));
      renderPage();

      // OIL (250-400 / 450-700) + plugs (100-200 / 150-300); the belt has no price.
      expect(await screen.findByText(/ביקור במוסך ב-83,000 ק״מ/)).toBeTruthy();
      expect(screen.getByText(/3 טיפולים/)).toBeTruthy();
      expect(screen.getByText("סה״כ לביקור")).toBeTruthy();
      expect(screen.getByText("₪350–600")).toBeTruthy();
      expect(screen.getByText("₪600–1,000")).toBeTruthy();
      expect(screen.getByText("לא כולל 1 טיפולים שעדיין אין לנו מחיר עבורם")).toBeTruthy();
      // A service that is alone at its km stays a plain card, with no visit header.
      expect(screen.getAllByText(/ביקור במוסך/)).toHaveLength(1);
      expect(screen.getByRole("heading", { name: "החלפת מסנן אוויר" })).toBeTruthy();
    });

    it("shows what owners reported paying, beside our estimate", async () => {
      mocks.getNextServices.mockResolvedValue(
        nextServices({
          scheduled: [
            {
              ...OIL,
              item: {
                ...OIL.item,
                cost: {
                  ...OIL.item.cost,
                  ownersPaid: {
                    label: "טיפול תקופתי ליונדאי i20",
                    average: 927,
                    min: 550,
                    max: 1694,
                    source: "דיווחי לקוחות באתר מידרג",
                  },
                },
              },
            },
          ],
        }),
      );
      renderPage();

      expect(await screen.findByText("מה שילמו בעלי רכב: טיפול תקופתי ליונדאי i20")).toBeTruthy();
      expect(screen.getByText("₪927")).toBeTruthy();
      expect(screen.getByText("₪550–1,694")).toBeTruthy();
      expect(screen.getByText(/דיווחי לקוחות באתר מידרג/)).toBeTruthy();
    });

    it("shows no work line when the data has no parts total to subtract", async () => {
      mocks.getNextServices.mockResolvedValue(nextServices({ scheduled: [OIL] }));
      renderPage();

      await screen.findByText("סה״כ במוסך עצמאי");
      expect(screen.queryByText(/עבודה \(משוער\)/)).toBeNull();
    });

    it("says the price is for parts only when the data has no garage total", async () => {
      const partsOnly: ScheduledService = { ...OIL, item: { ...OIL.item, cost: null } };
      mocks.getNextServices.mockResolvedValue(nextServices({ scheduled: [partsOnly] }));
      renderPage();

      expect(await screen.findByText("המחיר לחלקים בלבד. עלות העבודה אינה כלולה.")).toBeTruthy();
      expect(screen.queryByText("סה״כ במוסך עצמאי")).toBeNull();
    });

    it("does not say parts only when a garage total is shown", async () => {
      mocks.getNextServices.mockResolvedValue(nextServices({ scheduled: [OIL] }));
      renderPage();

      await screen.findByText("סה״כ במוסך עצמאי");
      expect(screen.queryByText(/לחלקים בלבד/)).toBeNull();
    });

    it("marks a service that was calculated by assuming the vehicle was serviced on schedule", async () => {
      mocks.getNextServices.mockResolvedValue(
        nextServices({ scheduled: [{ ...OIL, assumed: true }, AIR] }),
      );
      renderPage();

      const labels = await screen.findAllByText("בהנחה שהרכב טופל לפי הספר");
      expect(labels).toHaveLength(1);
    });

    it("shows the ask-the-garage items with their note", async () => {
      mocks.getNextServices.mockResolvedValue(
        nextServices({
          askGarage: [
            {
              item: {
                id: "coolant",
                name: "נוזל קירור",
                intervalKm: null,
                intervalMonths: null,
                actions: [],
                parts: [],
              },
              askGarage: true,
              notes: "כדאי לשאול במוסך מתי להחליף",
              costMin: null,
              costMax: null,
              verified: false,
            },
          ],
        }),
      );
      renderPage();

      expect(await screen.findByRole("heading", { name: "כדאי לשאול במוסך" })).toBeTruthy();
      expect(screen.getByText("נוזל קירור")).toBeTruthy();
      expect(screen.getByText("כדאי לשאול במוסך מתי להחליף")).toBeTruthy();
    });

    it("shows one clear message when the model has no schedule, and the rest still works", async () => {
      mocks.getNextServices.mockResolvedValue(
        nextServices({ match: "no-template", templateName: null, scheduled: [] }),
      );
      renderPage();

      expect(await screen.findByText("עדיין אין לנו תוכנית טיפולים לדגם הזה")).toBeTruthy();
      expect(screen.getByRole("button", { name: "עדכון קילומטראז׳" })).toBeTruthy();
      expect(screen.getByRole("heading", { name: "היסטוריית טיפולים" })).toBeTruthy();
      // Without a schedule there is nothing to pick from, so the form is not offered.
      expect(screen.queryByRole("button", { name: "תיעוד טיפול שבוצע" })).toBeNull();
    });

    it("offers a retry when the services cannot be loaded", async () => {
      mocks.getNextServices.mockRejectedValue(new ApiError("500", 500));
      renderPage();

      expect(await screen.findByRole("button", { name: "נסו שוב" })).toBeTruthy();
    });
  });

  describe("log a service", () => {
    async function openForm() {
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "תיעוד טיפול שבוצע" }));
    }

    it("saves the picked services with the date and km, then says it was saved", async () => {
      mocks.createServiceRecords.mockResolvedValue([]);
      await openForm();

      fireEvent.click(screen.getByLabelText("החלפת שמן"));
      fireEvent.change(screen.getByLabelText("קילומטראז׳ בטיפול"), { target: { value: "85,500" } });
      fireEvent.change(screen.getByLabelText("עלות (₪)"), { target: { value: "450" } });
      fireEvent.click(screen.getByRole("button", { name: "שמירת הטיפול" }));

      expect(await screen.findByText("הטיפול נשמר")).toBeTruthy();
      expect(mocks.createServiceRecords).toHaveBeenCalledWith("v1", {
        date: todayIso(),
        km: 85500,
        serviceKeys: ["oil"],
        cost: 450,
      });
    });

    it("does not save without at least one service", async () => {
      await openForm();

      fireEvent.click(screen.getByRole("button", { name: "שמירת הטיפול" }));

      expect(screen.getByText("יש לבחור לפחות טיפול אחד")).toBeTruthy();
      expect(mocks.createServiceRecords).not.toHaveBeenCalled();
    });

    it("does not save a date in the future", async () => {
      await openForm();

      fireEvent.click(screen.getByLabelText("החלפת שמן"));
      fireEvent.change(screen.getByLabelText("תאריך הטיפול"), { target: { value: "2999-01-01" } });
      fireEvent.click(screen.getByRole("button", { name: "שמירת הטיפול" }));

      expect(screen.getByText("התאריך לא יכול להיות בעתיד")).toBeTruthy();
      expect(mocks.createServiceRecords).not.toHaveBeenCalled();
    });

    it("shows a Hebrew message when the server rejects the service (400)", async () => {
      mocks.createServiceRecords.mockRejectedValue(new ApiError("400", 400));
      await openForm();

      fireEvent.click(screen.getByLabelText("החלפת שמן"));
      fireEvent.click(screen.getByRole("button", { name: "שמירת הטיפול" }));

      expect(await screen.findByText(/הנתונים אינם תקינים/)).toBeTruthy();
    });
  });

  describe("update the mileage", () => {
    it("saves the new km and keeps the last-service baseline", async () => {
      mocks.updateVehicle.mockResolvedValue({ ...VEHICLE, currentKm: 90000 });
      renderPage();

      fireEvent.click(await screen.findByRole("button", { name: "עדכון קילומטראז׳" }));
      fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "90000" } });
      fireEvent.click(screen.getByRole("button", { name: "שמירה" }));

      await waitFor(() =>
        expect(mocks.updateVehicle).toHaveBeenCalledWith("v1", {
          currentKm: 90000,
          lastServiceKm: 70000,
          lastServiceDate: "2026-03-01",
        }),
      );
    });

    it("does not save an invalid km", async () => {
      renderPage();

      fireEvent.click(await screen.findByRole("button", { name: "עדכון קילומטראז׳" }));
      fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "abc" } });
      fireEvent.click(screen.getByRole("button", { name: "שמירה" }));

      expect(screen.getByText(/מספר שלם/)).toBeTruthy();
      expect(mocks.updateVehicle).not.toHaveBeenCalled();
    });
  });

  describe("delete the vehicle", () => {
    it("asks inside the page first, and does nothing when the user cancels", async () => {
      renderPage();

      fireEvent.click(await screen.findByRole("button", { name: "מחיקת הרכב" }));
      expect(screen.getByText(/למחוק את הרכב\?/)).toBeTruthy();
      expect(mocks.deleteVehicle).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "ביטול" }));
      expect(screen.queryByText(/למחוק את הרכב\?/)).toBeNull();
      expect(mocks.deleteVehicle).not.toHaveBeenCalled();
    });

    it("deletes the vehicle after the confirmation and goes back to the list", async () => {
      mocks.deleteVehicle.mockResolvedValue(undefined);
      renderPage();

      fireEvent.click(await screen.findByRole("button", { name: "מחיקת הרכב" }));
      fireEvent.click(screen.getByRole("button", { name: "כן, למחוק את הרכב" }));

      expect(await screen.findByText("רשימת הרכבים")).toBeTruthy();
      expect(mocks.deleteVehicle).toHaveBeenCalledWith("v1");
    });

    it("keeps the vehicle and shows a message when the delete fails", async () => {
      mocks.deleteVehicle.mockRejectedValue(new ApiError("404", 404));
      renderPage();

      fireEvent.click(await screen.findByRole("button", { name: "מחיקת הרכב" }));
      fireEvent.click(screen.getByRole("button", { name: "כן, למחוק את הרכב" }));

      expect(await screen.findByText(/הרכב לא נמצא/)).toBeTruthy();
    });
  });

  describe("history", () => {
    const RECORDS = [
      record("r1", "oil", "2026-03-01", 70000, 500),
      record("r2", "air", "2026-03-01", 70000, 500),
      record("r3", "oil", "2026-01-10", 60000, 300),
    ];

    it("says when nothing was logged yet", async () => {
      renderPage();

      expect(await screen.findByText("עדיין לא תועדו טיפולים לרכב הזה.")).toBeTruthy();
    });

    it("groups the services of one visit and totals the cost once per visit", async () => {
      mocks.listServiceRecords.mockResolvedValue(RECORDS);
      renderPage();

      expect(await screen.findByText("1.3.2026", { selector: "h3" })).toBeTruthy();
      expect(screen.getByText("10.1.2026", { selector: "h3" })).toBeTruthy();
      // 500 (one visit, two records) + 300 = 800, not 1,300.
      expect(screen.getByText("₪800")).toBeTruthy();
    });

    it("deletes every record of a visit after the confirmation", async () => {
      mocks.listServiceRecords.mockResolvedValue(RECORDS);
      mocks.deleteServiceRecord.mockResolvedValue(undefined);
      renderPage();

      const deleteButtons = await screen.findAllByRole("button", { name: "מחיקה" });
      fireEvent.click(deleteButtons[0] as HTMLElement);
      expect(screen.getByText("למחוק את הטיפול הזה מההיסטוריה?")).toBeTruthy();
      expect(mocks.deleteServiceRecord).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "כן, למחוק" }));

      await waitFor(() => expect(mocks.deleteServiceRecord).toHaveBeenCalledTimes(2));
      expect(mocks.deleteServiceRecord).toHaveBeenCalledWith("v1", "r1");
      expect(mocks.deleteServiceRecord).toHaveBeenCalledWith("v1", "r2");
    });
  });
});
