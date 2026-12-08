import { describe, expect, it } from "vitest";
import {
  MAX_KM,
  normalizePlate,
  parseKm,
  validateCredentials,
  validateKm,
  validatePlate,
} from "./validation";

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

  it("rejects a password longer than 72 characters (the API limit)", () => {
    expect(validateCredentials({ ...VALID, password: "a".repeat(73) })).toHaveProperty("password");
    expect(validateCredentials({ ...VALID, password: "a".repeat(72) })).toEqual({});
  });
});

describe("plate", () => {
  it("removes dashes, spaces and letters", () => {
    expect(normalizePlate("220-12-602")).toBe("22012602");
    expect(normalizePlate(" 572 081 04 ")).toBe("57208104");
  });

  it("accepts 5 to 9 digits", () => {
    expect(validatePlate("22012602")).toBeUndefined();
    expect(validatePlate("12-345-67")).toBeUndefined();
    expect(validatePlate("12345")).toBeUndefined();
  });

  it("rejects an empty plate and a plate with too few or too many digits", () => {
    expect(validatePlate("")).toBeDefined();
    expect(validatePlate("abc")).toBeDefined();
    expect(validatePlate("1234")).toBeDefined();
    expect(validatePlate("1234567890")).toBeDefined();
  });
});

describe("mileage", () => {
  it("reads whole numbers, with or without separators", () => {
    expect(parseKm("85000")).toBe(85000);
    expect(parseKm("85,000")).toBe(85000);
    expect(parseKm(" 85 000 ")).toBe(85000);
    expect(parseKm("0")).toBe(0);
  });

  it("does not read decimals, negatives or text", () => {
    expect(parseKm("85.5")).toBeNull();
    expect(parseKm("-5")).toBeNull();
    expect(parseKm("abc")).toBeNull();
    expect(parseKm("")).toBeNull();
  });

  it("accepts 0 up to the API limit", () => {
    expect(validateKm("0")).toBeUndefined();
    expect(validateKm(String(MAX_KM))).toBeUndefined();
  });

  it("rejects an empty, invalid or too large value", () => {
    expect(validateKm("")).toBeDefined();
    expect(validateKm("12.5")).toBeDefined();
    expect(validateKm(String(MAX_KM + 1))).toBeDefined();
  });
});
