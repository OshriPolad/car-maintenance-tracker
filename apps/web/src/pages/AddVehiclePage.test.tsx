import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api";
import type { PlateLookup } from "../lib/vehicles";
import { renderWithProviders } from "../test/render";
import AddVehiclePage from "./AddVehiclePage";

const mocks = vi.hoisted(() => ({
  lookupPlate: vi.fn(),
  createVehicle: vi.fn(),
  requestSchedule: vi.fn(),
}));

// Only the network calls are replaced. The error messages stay real.
vi.mock("../lib/vehicles", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/vehicles")>();
  return {
    ...actual,
    lookupPlate: mocks.lookupPlate,
    createVehicle: mocks.createVehicle,
    requestSchedule: mocks.requestSchedule,
  };
});

const FOUND: PlateLookup = {
  plate: "22012602",
  make: "טויוטה צרפת",
  model: "YARIS",
  year: 2020,
  vehicleType: "CAR",
  fuelType: "PETROL",
  testValidUntil: "2027-06-27T00:00:00.000Z",
};

function renderPage() {
  renderWithProviders(
    <Routes>
      <Route path="/vehicles/new" element={<AddVehiclePage />} />
      <Route path="/vehicles" element={<p>רשימת הרכבים</p>} />
    </Routes>,
    { route: "/vehicles/new" },
  );
}

/** Searches the plate, confirms the vehicle and waits for the mileage form. */
async function goToMileageStep() {
  mocks.lookupPlate.mockResolvedValue(FOUND);
  renderPage();
  search("22012602");
  await screen.findByText("זה הרכב שלך?");
  fireEvent.click(screen.getByRole("button", { name: "כן, זה הרכב שלי" }));
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: "הוספת הרכב" }));
}

function search(plate: string) {
  fireEvent.change(screen.getByLabelText("מספר רישוי"), { target: { value: plate } });
  fireEvent.click(screen.getByRole("button", { name: "חיפוש רכב" }));
}

describe("AddVehiclePage", () => {
  beforeEach(() => {
    mocks.lookupPlate.mockReset();
    mocks.createVehicle.mockReset();
    mocks.requestSchedule.mockReset();
  });

  it("shows what was found and asks if it is the user's vehicle", async () => {
    mocks.lookupPlate.mockResolvedValue(FOUND);
    renderPage();

    search("220-12-602");

    expect(await screen.findByText("זה הרכב שלך?")).toBeTruthy();
    expect(screen.getByText("YARIS")).toBeTruthy();
    expect(screen.getByText("טויוטה צרפת")).toBeTruthy();
    expect(screen.getByText("2020")).toBeTruthy();
    expect(screen.getByText("בנזין")).toBeTruthy();
    // The plate is sent without dashes.
    expect(mocks.lookupPlate.mock.calls[0]?.[0]).toBe("22012602");
  });

  it("does not search for an invalid plate", () => {
    renderPage();

    search("12");

    expect(screen.getByText(/מספר רישוי תקין מכיל/)).toBeTruthy();
    expect(mocks.lookupPlate).not.toHaveBeenCalled();
  });

  it("says when the plate is not found (404)", async () => {
    mocks.lookupPlate.mockRejectedValue(new ApiError("404", 404));
    renderPage();

    search("22012602");

    expect(await screen.findByText(/לא מצאנו רכב/)).toBeTruthy();
  });

  it("says to try again later when the registry is down (502)", async () => {
    mocks.lookupPlate.mockRejectedValue(new ApiError("502", 502));
    renderPage();

    search("22012602");

    expect(await screen.findByText(/נסו שוב בעוד כמה דקות/)).toBeTruthy();
  });

  it("goes back to the plate step when the user says it is not their vehicle", async () => {
    mocks.lookupPlate.mockResolvedValue(FOUND);
    renderPage();
    search("22012602");
    await screen.findByText("זה הרכב שלך?");

    fireEvent.click(screen.getByRole("button", { name: "לא, חיפוש אחר" }));

    expect(screen.getByRole("button", { name: "חיפוש רכב" })).toBeTruthy();
    // What the user typed is still there.
    expect((screen.getByLabelText("מספר רישוי") as HTMLInputElement).value).toBe("22012602");
  });

  it("saves the vehicle with its plate and mileage, then shows the list", async () => {
    mocks.lookupPlate.mockResolvedValue(FOUND);
    mocks.createVehicle.mockResolvedValue({ id: "v1" });
    renderPage();
    search("22012602");
    await screen.findByText("זה הרכב שלך?");
    fireEvent.click(screen.getByRole("button", { name: "כן, זה הרכב שלי" }));

    fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "85,000" } });
    fireEvent.click(screen.getByRole("button", { name: "הוספת הרכב" }));

    expect(await screen.findByText("רשימת הרכבים")).toBeTruthy();
    expect(mocks.createVehicle.mock.calls[0]?.[0]).toEqual({
      plate: "22012602",
      currentKm: 85000,
      lastServiceKm: null,
      lastServiceDate: null,
    });
  });

  it("sends the km and date of the last service when they are filled", async () => {
    mocks.createVehicle.mockResolvedValue({ id: "v1" });
    await goToMileageStep();

    fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "85000" } });
    fireEvent.change(screen.getByLabelText("קילומטראז׳ בטיפול האחרון"), {
      target: { value: "70,000" },
    });
    fireEvent.change(screen.getByLabelText("תאריך הטיפול האחרון"), {
      target: { value: "2026-03-01" },
    });
    save();

    expect(await screen.findByText("רשימת הרכבים")).toBeTruthy();
    expect(mocks.createVehicle.mock.calls[0]?.[0]).toEqual({
      plate: "22012602",
      currentKm: 85000,
      lastServiceKm: 70000,
      lastServiceDate: "2026-03-01",
    });
  });

  it("hides the last-service fields and sends null when the user does not know", async () => {
    mocks.createVehicle.mockResolvedValue({ id: "v1" });
    await goToMileageStep();

    fireEvent.change(screen.getByLabelText("קילומטראז׳ בטיפול האחרון"), {
      target: { value: "70000" },
    });
    fireEvent.click(screen.getByLabelText("אני לא יודע/ת"));

    expect(screen.queryByLabelText("קילומטראז׳ בטיפול האחרון")).toBeNull();
    expect(screen.queryByLabelText("תאריך הטיפול האחרון")).toBeNull();

    fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "85000" } });
    save();

    expect(await screen.findByText("רשימת הרכבים")).toBeTruthy();
    expect(mocks.createVehicle.mock.calls[0]?.[0]).toEqual({
      plate: "22012602",
      currentKm: 85000,
      lastServiceKm: null,
      lastServiceDate: null,
    });
  });

  it("does not save when the last service km is higher than the current km", async () => {
    await goToMileageStep();

    fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "85000" } });
    fireEvent.change(screen.getByLabelText("קילומטראז׳ בטיפול האחרון"), {
      target: { value: "90000" },
    });
    save();

    expect(screen.getByText(/לא יכול להיות גבוה מהקילומטראז׳ הנוכחי/)).toBeTruthy();
    expect(mocks.createVehicle).not.toHaveBeenCalled();
  });

  it("does not save when the last service date is in the future", async () => {
    await goToMileageStep();

    fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "85000" } });
    fireEvent.change(screen.getByLabelText("תאריך הטיפול האחרון"), {
      target: { value: "2999-01-01" },
    });
    save();

    expect(screen.getByText("התאריך לא יכול להיות בעתיד")).toBeTruthy();
    expect(mocks.createVehicle).not.toHaveBeenCalled();
  });

  it("does not save an invalid mileage", async () => {
    mocks.lookupPlate.mockResolvedValue(FOUND);
    renderPage();
    search("22012602");
    await screen.findByText("זה הרכב שלך?");
    fireEvent.click(screen.getByRole("button", { name: "כן, זה הרכב שלי" }));

    fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "הוספת הרכב" }));

    expect(screen.getByText(/מספר שלם/)).toBeTruthy();
    expect(mocks.createVehicle).not.toHaveBeenCalled();
  });

  it("says when the user already has this vehicle (409)", async () => {
    mocks.lookupPlate.mockResolvedValue(FOUND);
    mocks.createVehicle.mockRejectedValue(new ApiError("409", 409));
    renderPage();
    search("22012602");
    await screen.findByText("זה הרכב שלך?");
    fireEvent.click(screen.getByRole("button", { name: "כן, זה הרכב שלי" }));

    fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "85000" } });
    fireEvent.click(screen.getByRole("button", { name: "הוספת הרכב" }));

    expect(await screen.findByText("הרכב כבר קיים אצלך")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("link", { name: "לרכבים שלי" })).toBeTruthy());
  });

  it("says when the account reached the 20-vehicle limit (409)", async () => {
    mocks.lookupPlate.mockResolvedValue(FOUND);
    mocks.createVehicle.mockRejectedValue(
      new ApiError("409", 409, "A user can have at most 20 vehicles. Delete one to add another."),
    );
    renderPage();
    search("22012602");
    await screen.findByText("זה הרכב שלך?");
    fireEvent.click(screen.getByRole("button", { name: "כן, זה הרכב שלי" }));

    fireEvent.change(screen.getByLabelText("קילומטראז׳ נוכחי"), { target: { value: "85000" } });
    fireEvent.click(screen.getByRole("button", { name: "הוספת הרכב" }));

    expect(
      await screen.findByText("אפשר לשמור עד 20 רכבים בחשבון. מחקו רכב כדי להוסיף חדש"),
    ).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("link", { name: "לרכבים שלי" })).toBeTruthy());
  });

  it("W1: shows the schedule-available notice when hasSchedule is true", async () => {
    mocks.lookupPlate.mockResolvedValue({ ...FOUND, hasSchedule: true });
    renderPage();

    search("22012602");

    expect(
      await screen.findByText("יש לנו תוכנית טיפולים לדגם הזה. אחרי השמירה נציג את הטיפול הבא."),
    ).toBeTruthy();
  });

  it("W2: shows the no-schedule notice and keeps confirm enabled when hasSchedule is false", async () => {
    mocks.lookupPlate.mockResolvedValue({ ...FOUND, hasSchedule: false });
    renderPage();

    search("22012602");

    expect(
      await screen.findByText(
        "עדיין אין לנו תוכנית טיפולים לדגם הזה. אפשר לשמור את הרכב ולתעד טיפולים, אבל לא נוכל להציג את הטיפול הבא.",
      ),
    ).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "כן, זה הרכב שלי" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("W3: shows neither schedule notice when hasSchedule is missing", async () => {
    mocks.lookupPlate.mockResolvedValue(FOUND);
    renderPage();

    search("22012602");

    expect(await screen.findByText("זה הרכב שלך?")).toBeTruthy();
    expect(
      screen.queryByText("יש לנו תוכנית טיפולים לדגם הזה. אחרי השמירה נציג את הטיפול הבא."),
    ).toBeNull();
    expect(
      screen.queryByText(
        "עדיין אין לנו תוכנית טיפולים לדגם הזה. אפשר לשמור את הרכב ולתעד טיפולים, אבל לא נוכל להציג את הטיפול הבא.",
      ),
    ).toBeNull();
  });

  it("W4: sends a schedule request and replaces the button with a thank-you message", async () => {
    mocks.lookupPlate.mockResolvedValue({ ...FOUND, hasSchedule: false });
    mocks.requestSchedule.mockResolvedValue(undefined);
    renderPage();

    search("22012602");
    fireEvent.click(await screen.findByRole("button", { name: "בקשו שנוסיף את הדגם הזה" }));

    expect(await screen.findByText("תודה, רשמנו את הבקשה.")).toBeTruthy();
    expect(mocks.requestSchedule).toHaveBeenCalledTimes(1);
    expect(mocks.requestSchedule.mock.calls[0]?.[0]).toBe("22012602");
    expect(screen.queryByRole("button", { name: "בקשו שנוסיף את הדגם הזה" })).toBeNull();
  });

  it("W5: shows an error alert and keeps the button when requesting a schedule fails", async () => {
    mocks.lookupPlate.mockResolvedValue({ ...FOUND, hasSchedule: false });
    mocks.requestSchedule.mockRejectedValue(new ApiError("502", 502));
    renderPage();

    search("22012602");
    fireEvent.click(await screen.findByRole("button", { name: "בקשו שנוסיף את הדגם הזה" }));

    expect(await screen.findByText("לא הצלחנו לרשום את הבקשה. נסו שוב מאוחר יותר.")).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "בקשו שנוסיף את הדגם הזה" })).toBeTruthy();
  });

  it("W6: does not show the request-schedule button when hasSchedule is true", async () => {
    mocks.lookupPlate.mockResolvedValue({ ...FOUND, hasSchedule: true });
    renderPage();

    search("22012602");

    expect(await screen.findByText("זה הרכב שלך?")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "בקשו שנוסיף את הדגם הזה" })).toBeNull();
  });
});
