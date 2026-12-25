import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api";
import { renderWithProviders } from "../test/render";
import SettingsPage from "./SettingsPage";

const mocks = vi.hoisted(() => ({
  getReminderSettings: vi.fn(),
  updateReminderSettings: vi.fn(),
}));

// Only the network calls are replaced.
vi.mock("../lib/reminders", () => ({
  getReminderSettings: mocks.getReminderSettings,
  updateReminderSettings: mocks.updateReminderSettings,
}));

const ALL_ON = { service: true, test: true, updateKm: true };

function box(name: string): HTMLInputElement {
  return screen.getByRole("checkbox", { name }) as HTMLInputElement;
}

describe("SettingsPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getReminderSettings.mockResolvedValue(ALL_ON);
  });

  it("S1: shows the three reminders with the saved state of each", async () => {
    mocks.getReminderSettings.mockResolvedValue({ service: true, test: false, updateKm: true });
    renderWithProviders(<SettingsPage />);

    await waitFor(() => expect(box("טיפול מתקרב או באיחור").checked).toBe(true));
    expect(box("טסט שעומד לפוג").checked).toBe(false);
    expect(box("עדכון קילומטראז׳").checked).toBe(true);
  });

  it("S2: turning one reminder off saves only that switch and shows the saved state", async () => {
    mocks.updateReminderSettings.mockResolvedValue({ ...ALL_ON, updateKm: false });
    renderWithProviders(<SettingsPage />);

    fireEvent.click(await screen.findByRole("checkbox", { name: "עדכון קילומטראז׳" }));

    await waitFor(() => expect(box("עדכון קילומטראז׳").checked).toBe(false));
    expect(mocks.updateReminderSettings).toHaveBeenCalledTimes(1);
    expect(mocks.updateReminderSettings.mock.calls[0][0]).toEqual({ updateKm: false });
    expect(box("טיפול מתקרב או באיחור").checked).toBe(true);
    expect(screen.getByText("נשמר")).toBeTruthy();
  });

  it("S3: turning a reminder back on sends true", async () => {
    mocks.getReminderSettings.mockResolvedValue({ ...ALL_ON, test: false });
    mocks.updateReminderSettings.mockResolvedValue(ALL_ON);
    renderWithProviders(<SettingsPage />);

    fireEvent.click(await screen.findByRole("checkbox", { name: "טסט שעומד לפוג" }));

    await waitFor(() => expect(box("טסט שעומד לפוג").checked).toBe(true));
    expect(mocks.updateReminderSettings.mock.calls[0][0]).toEqual({ test: true });
  });

  it("S4: a failed save keeps the old state and says the change was not saved", async () => {
    mocks.updateReminderSettings.mockRejectedValue(new ApiError("boom", 500));
    renderWithProviders(<SettingsPage />);

    fireEvent.click(await screen.findByRole("checkbox", { name: "טיפול מתקרב או באיחור" }));

    expect((await screen.findByRole("alert")).textContent).toContain("השינוי לא נשמר");
    expect(box("טיפול מתקרב או באיחור").checked).toBe(true);
  });

  it("S5: shows an error, and no switches, when the settings cannot be loaded", async () => {
    mocks.getReminderSettings.mockRejectedValue(new ApiError("boom", 500));
    renderWithProviders(<SettingsPage />);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });
});
