import { describe, expect, it } from "vitest";
import {
  MAX_KM,
  isRealIsoDate,
  normalizePlate,
  parseKm,
  todayIso,
  validateCost,
  validateCredentials,
  validateKm,
  validateLastServiceKm,
  validatePlate,
  validateRequiredDate,
  validateServiceDate,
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

describe("todayIso", () => {
  it("formats a date as YYYY-MM-DD with leading zeros", () => {
    expect(todayIso(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(todayIso(new Date(2026, 11, 13))).toBe("2026-12-13");
  });
});

describe("isRealIsoDate", () => {
  it("accepts real days, including 29 February of a leap year", () => {
    expect(isRealIsoDate("2026-12-13")).toBe(true);
    expect(isRealIsoDate("2028-02-29")).toBe(true);
  });

  it("rejects days that do not exist and other formats", () => {
    expect(isRealIsoDate("2026-02-30")).toBe(false);
    expect(isRealIsoDate("2027-02-29")).toBe(false);
    expect(isRealIsoDate("2026-13-01")).toBe(false);
    expect(isRealIsoDate("13/12/2026")).toBe(false);
    expect(isRealIsoDate("")).toBe(false);
  });
});

describe("validateLastServiceKm", () => {
  it("allows an empty value, because the field is optional", () => {
    expect(validateLastServiceKm("", 85000)).toBeUndefined();
    expect(validateLastServiceKm("   ", 85000)).toBeUndefined();
  });

  it("accepts a whole number up to the current km", () => {
    expect(validateLastServiceKm("70,000", 85000)).toBeUndefined();
    expect(validateLastServiceKm("85000", 85000)).toBeUndefined();
  });

  it("rejects a value above the current km", () => {
    expect(validateLastServiceKm("90000", 85000)).toBeDefined();
  });

  it("rejects text, decimals and too large values", () => {
    expect(validateLastServiceKm("abc", 85000)).toBeDefined();
    expect(validateLastServiceKm("1.5", 85000)).toBeDefined();
    expect(validateLastServiceKm("3000000", null)).toBeDefined();
  });

  it("does not compare with the current km when that is not valid yet", () => {
    expect(validateLastServiceKm("90000", null)).toBeUndefined();
  });
});

describe("validateServiceDate", () => {
  it("allows an empty value, because the field is optional", () => {
    expect(validateServiceDate("", "2026-12-13")).toBeUndefined();
  });

  it("accepts today and past days", () => {
    expect(validateServiceDate("2026-12-13", "2026-12-13")).toBeUndefined();
    expect(validateServiceDate("2025-06-01", "2026-12-13")).toBeUndefined();
  });

  it("rejects a day in the future", () => {
    expect(validateServiceDate("2026-12-14", "2026-12-13")).toBeDefined();
  });

  it("rejects a date that does not exist", () => {
    expect(validateServiceDate("2026-02-30", "2026-12-13")).toBeDefined();
  });
});

describe("validateCost", () => {
  it("allows an empty cost, because it is optional", () => {
    expect(validateCost("")).toBeUndefined();
  });

  it("accepts whole shekels, with or without a thousands separator", () => {
    expect(validateCost("450")).toBeUndefined();
    expect(validateCost("1,200")).toBeUndefined();
    expect(validateCost("0")).toBeUndefined();
  });

  it("rejects text, decimals, negative and too large amounts", () => {
    expect(validateCost("abc")).toBeDefined();
    expect(validateCost("12.5")).toBeDefined();
    expect(validateCost("-5")).toBeDefined();
    expect(validateCost("5000000")).toBeDefined();
  });
});

describe("validateRequiredDate", () => {
  it("asks for a date when it is empty", () => {
    expect(validateRequiredDate("", "2026-12-13")).toBeDefined();
  });

  it("accepts today and rejects the future", () => {
    expect(validateRequiredDate("2026-12-13", "2026-12-13")).toBeUndefined();
    expect(validateRequiredDate("2026-12-14", "2026-12-13")).toBeDefined();
  });
});
