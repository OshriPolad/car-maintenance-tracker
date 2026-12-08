import { describe, expect, it } from "vitest";
import { getRedirectTarget } from "./redirect";

describe("getRedirectTarget", () => {
  it("goes back to the page that asked for a login, with its query string", () => {
    expect(getRedirectTarget({ from: { pathname: "/vehicles/new", search: "?a=1" } })).toBe(
      "/vehicles/new?a=1",
    );
  });

  it("falls back to /vehicles", () => {
    expect(getRedirectTarget(null)).toBe("/vehicles");
    expect(getRedirectTarget(undefined)).toBe("/vehicles");
    expect(getRedirectTarget({})).toBe("/vehicles");
  });

  it("never leaves the site", () => {
    expect(getRedirectTarget({ from: { pathname: "https://evil.example" } })).toBe("/vehicles");
    expect(getRedirectTarget({ from: { pathname: "//evil.example" } })).toBe("/vehicles");
  });
});
