import { describe, expect, it } from "vitest";
import { scrubSentryEvent, scrubText, scrubUrl } from "./scrub";

// A token-shaped string for the tests, put together at run time so that no token literal sits in
// the repository (the secret scanner would flag it). It is not a real token.
const TOKEN = [
  "eyJ" + "hbGciOiJub25lIn0",
  "eyJ" + "zdWIiOiJ0ZXN0LW9ubHkifQ",
  "bm90LWEtcmVhbC1zaWduYXR1cmU",
].join(".");

describe("scrubText", () => {
  it("masks emails", () => {
    expect(scrubText("login failed for dana.levi+test@example.co.il today")).toBe(
      "login failed for [email] today",
    );
  });

  it("masks plates, plain and with dashes, 7 and 8 digits", () => {
    expect(scrubText("plate 1234567 not found")).toBe("plate [plate] not found");
    expect(scrubText("plate 12345678 not found")).toBe("plate [plate] not found");
    expect(scrubText("plates 12-345-67 and 123-45-678")).toBe("plates [plate] and [plate]");
  });

  it("masks tokens", () => {
    expect(scrubText(`header was Bearer ${TOKEN}`)).toBe("header was Bearer [token]");
    expect(scrubText(`refresh ${TOKEN} rejected`)).toBe("refresh [token] rejected");
  });

  it("leaves ordinary numbers and ids alone", () => {
    const text = "vehicle 0af7d512-a425-4b09-8c1e-2b6f9d3e7a10 at 67000 km, status 404, year 2019";
    expect(scrubText(text)).toBe(text);
  });
});

describe("scrubUrl", () => {
  it("drops the query string and the fragment", () => {
    expect(scrubUrl("https://api.example.com/api/vehicles?email=a@b.co&x=1#top")).toBe(
      "https://api.example.com/api/vehicles",
    );
  });

  it("masks a plate in the path", () => {
    expect(scrubUrl("/api/vehicles/lookup/1234567")).toBe("/api/vehicles/lookup/[plate]");
  });
});

describe("scrubSentryEvent", () => {
  const event = {
    event_id: "abc",
    level: "error",
    message: "Lookup of 1234567 failed for a@b.co",
    transaction: "GET /api/vehicles/lookup/1234567?debug=1",
    request: {
      method: "POST",
      url: "https://cmt-api.example.com/api/auth/login?next=/vehicles",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        cookie: "session=secret",
        "user-agent": "Mozilla/5.0",
        referer: "https://app.example.com/vehicles?plate=1234567",
      },
      cookies: { session: "secret" },
      data: { email: "a@b.co", password: "a-long-password" },
      query_string: "next=/vehicles",
    },
    user: { id: "user-1", email: "a@b.co", username: "dana", ip_address: "203.0.113.7" },
    exception: {
      values: [{ type: "Error", value: `Token ${TOKEN} rejected for a@b.co` }, { type: "Other" }],
    },
    breadcrumbs: [
      {
        category: "fetch",
        message: "GET for a@b.co",
        data: { url: "https://x.example/api/vehicles/lookup/12-345-67?q=1", status_code: 404 },
      },
      { category: "navigation", data: { from: "/login?email=a@b.co", to: "/vehicles" } },
    ],
    extra: { body: { password: "a-long-password" } },
  };

  const clean = scrubSentryEvent(event);
  const serialized = JSON.stringify(clean);

  it("removes the Authorization header, cookies, the body and the query string", () => {
    expect(clean.request.headers).toEqual({
      "user-agent": "Mozilla/5.0",
      referer: "https://app.example.com/vehicles?plate=[plate]",
    });
    expect(clean.request).not.toHaveProperty("cookies");
    expect(clean.request).not.toHaveProperty("data");
    expect(clean.request).not.toHaveProperty("query_string");
    expect(clean.request.url).toBe("https://cmt-api.example.com/api/auth/login");
    expect(clean.request.method).toBe("POST");
  });

  it("keeps only the user id", () => {
    expect(clean.user).toEqual({ id: "user-1" });
  });

  it("masks messages, error texts, the transaction and breadcrumbs", () => {
    expect(clean.message).toBe("Lookup of [plate] failed for [email]");
    expect(clean.transaction).toBe("GET /api/vehicles/lookup/[plate]");
    expect(clean.exception.values[0].value).toBe("Token [token] rejected for [email]");
    expect(clean.exception.values[1]).toEqual({ type: "Other" });
    expect(clean.breadcrumbs[0]).toEqual({
      category: "fetch",
      message: "GET for [email]",
      data: { url: "https://x.example/api/vehicles/lookup/[plate]", status_code: 404 },
    });
    expect(clean.breadcrumbs[1].data).toEqual({ from: "/login", to: "/vehicles" });
  });

  it("removes extra and leaves no secret or personal data anywhere", () => {
    expect(clean).not.toHaveProperty("extra");
    for (const secret of [
      TOKEN,
      "a@b.co",
      "1234567",
      "12-345-67",
      "a-long-password",
      "203.0.113.7",
      "session=secret",
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("keeps the other fields and does not change the input", () => {
    expect(clean.event_id).toBe("abc");
    expect(clean.level).toBe("error");
    expect(event.request.headers.Authorization).toContain("Bearer");
    expect(event.user.email).toBe("a@b.co");
    expect(event.extra.body.password).toBe("a-long-password");
  });

  it("handles an event with none of the optional parts", () => {
    expect(scrubSentryEvent({})).toEqual({});
    expect(scrubSentryEvent({ user: { email: "a@b.co" } })).toEqual({ user: {} });
  });
});
