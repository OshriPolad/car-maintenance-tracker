import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api";
import { renderWithProviders } from "../test/render";
import LoginPage from "./LoginPage";

const mocks = vi.hoisted(() => ({ login: vi.fn() }));

// Only the network call is replaced. The error messages and the rest of lib/auth stay real.
vi.mock("../lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/auth")>();
  return { ...actual, authApi: { ...actual.authApi, login: mocks.login } };
});

function fillAndSubmit(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("אימייל"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("סיסמה"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "התחברות" }));
}

describe("LoginPage", () => {
  it("shows validation errors for an empty form and does not call the server", () => {
    mocks.login.mockReset();
    renderWithProviders(<LoginPage />);

    fireEvent.click(screen.getByRole("button", { name: "התחברות" }));

    expect(screen.getByText("יש להזין כתובת אימייל")).toBeTruthy();
    expect(screen.getByText("יש להזין סיסמה")).toBeTruthy();
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it("shows the password length rule", () => {
    mocks.login.mockReset();
    renderWithProviders(<LoginPage />);

    fillAndSubmit("lior@example.com", "1234567");

    expect(screen.getByText("הסיסמה חייבת להכיל לפחות 8 תווים")).toBeTruthy();
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it("starts the session with the tokens the API returns", async () => {
    mocks.login.mockReset();
    mocks.login.mockResolvedValue({ accessToken: "access", refreshToken: "refresh" });
    const signIn = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(<LoginPage />, { auth: { signIn } });

    fillAndSubmit("lior@example.com", "12345678");

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith({ accessToken: "access", refreshToken: "refresh" }),
    );
    expect(mocks.login.mock.calls[0]?.[0]).toEqual({
      email: "lior@example.com",
      password: "12345678",
    });
  });

  it("shows a clear message for a wrong password (401)", async () => {
    mocks.login.mockReset();
    mocks.login.mockRejectedValue(new ApiError("401", 401));
    renderWithProviders(<LoginPage />);

    fillAndSubmit("lior@example.com", "12345678");

    expect(await screen.findByText("אימייל או סיסמה שגויים")).toBeTruthy();
  });

  it("shows its own message for too many attempts (429)", async () => {
    mocks.login.mockReset();
    mocks.login.mockRejectedValue(new ApiError("429", 429));
    renderWithProviders(<LoginPage />);

    fillAndSubmit("lior@example.com", "12345678");

    expect(await screen.findByText(/יותר מדי ניסיונות/)).toBeTruthy();
  });
});
