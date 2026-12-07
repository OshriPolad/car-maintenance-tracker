import { describe, expect, it } from "vitest";
import { formatDate, formatPlate, formatYear } from "./format";

describe("formatPlate", () => {
  it("formats 7 and 8 digit plates", () => {
    expect(formatPlate("1234567")).toBe("12-345-67");
    expect(formatPlate("22012602")).toBe("220-12-602");
  });

  it("leaves other lengths as they are", () => {
    expect(formatPlate("12345")).toBe("12345");
  });
});

describe("formatYear", () => {
  it("shows the year, or a text when the registry has none (0)", () => {
    expect(formatYear(2020)).toBe("2020");
    expect(formatYear(0)).toBe("שנה לא ידועה");
  });
});

describe("formatDate", () => {
  it("returns null for an invalid date", () => {
    expect(formatDate("not-a-date")).toBeNull();
  });

  it("keeps the calendar day of a midnight-UTC timestamp", () => {
    expect(formatDate("2027-06-27T00:00:00.000Z")).toContain("27");
  });
});
