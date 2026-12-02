import { describe, expect, it } from "vitest";
import { validateCredentials } from "./validation";

const VALID = { email: "lior@example.com", password: "12345678" };

describe("validateCredentials", () => {
  it("accepts a valid email and password", () => {
    expect(validateCredentials(VALID)).toEqual({});
  });

  it("rejects an empty email", () => {
    expect(validateCredentials({ ...VALID, email: "  " })).toHaveProperty("email");
  });

  it("rejects an email without a domain", () => {
    expect(validateCredentials({ ...VALID, email: "lior@" })).toHaveProperty("email");
    expect(validateCredentials({ ...VALID, email: "lior" })).toHaveProperty("email");
  });

  it("rejects a password shorter than 8 characters", () => {
    expect(validateCredentials({ ...VALID, password: "1234567" })).toHaveProperty("password");
  });

  it("accepts a password of exactly 8 characters", () => {
    const errors = validateCredentials({ ...VALID, password: "12345678" });
    expect(errors).not.toHaveProperty("password");
  });
});
