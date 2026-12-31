import type { Page, Route } from "@playwright/test";

export interface RecordedRequest {
  method: string;
  /** Path after /api, without the query string, e.g. "/vehicles/veh-1". */
  path: string;
  /** Parsed JSON body, or null. */
  body: unknown;
}

export interface FakeApi {
  /** Every request the page sent to /api, in order. */
  requests: RecordedRequest[];
  /** Requests the fake API has no answer for. Must stay empty. */
  unexpected: RecordedRequest[];
}

export const TEST_USER = { email: "driver@example.com", password: "correct-horse-1" };
export const TEST_PLATE = "1234567";

export const LOOKUP_FIXTURE = {
  plate: "1234567",
  make: "יונדאי טורקיה",
  model: "I20",
  year: 2017,
  vehicleType: "CAR",
  fuelType: "PETROL",
  testValidUntil: "2027-06-27T00:00:00.000Z",
};

export const VEHICLE_FIXTURE = {
  id: "veh-1",
  plate: "1234567",
  make: "יונדאי טורקיה",
  model: "I20",
  year: 2017,
  vehicleType: "CAR",
  fuelType: "PETROL",
  currentKm: 0, // replaced by the request body
  kmUpdatedAt: "2026-12-01T10:00:00.000Z",
  lastServiceKm: null as number | null,
  lastServiceDate: null as string | null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

export const NEXT_SERVICES_FIXTURE = {
  match: "matched",
  templateName: "Hyundai i20 (2015-2018)",
  scheduled: [
    {
      item: {
        id: "oil-change",
        name: "החלפת שמן מנוע ומסנן שמן",
        intervalKm: 15000,
        intervalMonths: 12,
        actions: ["החלפת שמן מנוע", "החלפת מסנן שמן"],
        parts: [{ name: "שמן מנוע", quantity: 4, unit: "ליטר" }],
        cost: {
          independentMin: 369,
          independentMax: 654,
          authorizedMin: 489,
          authorizedMax: 874,
        },
      },
      dueAtKm: 75000,
      dueAtDate: null,
      status: "due-soon",
      costMin: null,
      costMax: null,
      verified: false,
      assumed: true,
    },
    {
      item: {
        id: "air-filter",
        name: "החלפת מסנן אוויר",
        intervalKm: 30000,
        intervalMonths: null,
        actions: ["החלפת מסנן אוויר"],
        parts: [],
      },
      dueAtKm: 90000,
      dueAtDate: null,
      status: "ok",
      costMin: null,
      costMax: null,
      verified: false,
    },
  ],
  askGarage: [],
};

interface FakeVehicle {
  id: string;
  plate: string;
  make: string;
  model: string;
  year: number;
  vehicleType: string;
  fuelType: string;
  currentKm: number | null;
  kmUpdatedAt: string;
  lastServiceKm: number | null;
  lastServiceDate: string | null;
  createdAt: string;
  updatedAt: string;
}

interface FakeServiceRecord {
  id: string;
  serviceKey: string;
  date: string;
  km: number;
  cost: number | null;
  notes: string | null;
  createdAt: string;
}

function fulfillJson(route: Route, status: number, data: unknown): Promise<void> {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(data),
  });
}

function fulfillNoContent(route: Route): Promise<void> {
  return route.fulfill({ status: 204 });
}

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null) {
    return value as Record<string, unknown>;
  }
  return {};
}

/** Call once per test, before the first page.goto. */
export async function installFakeApi(page: Page): Promise<FakeApi> {
  const requests: RecordedRequest[] = [];
  const unexpected: RecordedRequest[] = [];

  let user: { email: string; password: string } | null = null;
  let tokenCounter = 0;
  let accessToken: string | null = null;
  let refreshToken: string | null = null;
  let vehicle: FakeVehicle | null = null;
  let records: FakeServiceRecord[] = [];
  let recordCounter = 0;

  function issueTokenPair(): { accessToken: string; refreshToken: string } {
    tokenCounter += 1;
    accessToken = `fake-access-${tokenCounter}`;
    refreshToken = `fake-refresh-${tokenCounter}`;
    return { accessToken, refreshToken };
  }

  function isAuthorized(route: Route): boolean {
    if (accessToken === null) return false;
    return route.request().headers()["authorization"] === `Bearer ${accessToken}`;
  }

  // A new user gets every reminder.
  const reminderSettings = { service: true, test: true, updateKm: true };

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const apiIndex = url.pathname.indexOf("/api");
    const path = apiIndex >= 0 ? url.pathname.slice(apiIndex + 4) : url.pathname;

    let body: unknown = null;
    const rawBody = request.postData();
    if (rawBody) {
      try {
        body = JSON.parse(rawBody);
      } catch {
        body = null;
      }
    }

    const recorded: RecordedRequest = { method, path, body };
    requests.push(recorded);

    // 1. GET /health
    if (method === "GET" && path === "/health") {
      return fulfillJson(route, 200, {
        status: "ok",
        db: "up",
        timestamp: "2026-12-01T10:00:00.000Z",
      });
    }

    // 2. POST /auth/register
    if (method === "POST" && path === "/auth/register") {
      const b = asObject(body);
      const email = typeof b.email === "string" ? b.email : "";
      const password = typeof b.password === "string" ? b.password : "";
      if (user !== null && user.email === email) {
        return fulfillJson(route, 409, { message: "Email already registered" });
      }
      user = { email, password };
      return fulfillJson(route, 201, issueTokenPair());
    }

    // 3. POST /auth/login
    if (method === "POST" && path === "/auth/login") {
      const b = asObject(body);
      if (user !== null && user.email === b.email && user.password === b.password) {
        return fulfillJson(route, 200, issueTokenPair());
      }
      return fulfillJson(route, 401, { message: "Invalid email or password" });
    }

    // 4. POST /auth/refresh
    if (method === "POST" && path === "/auth/refresh") {
      const b = asObject(body);
      if (refreshToken !== null && b.refreshToken === refreshToken) {
        return fulfillJson(route, 200, issueTokenPair());
      }
      return fulfillJson(route, 401, { message: "Invalid refresh token" });
    }

    // 5. POST /auth/logout
    if (method === "POST" && path === "/auth/logout") {
      accessToken = null;
      refreshToken = null;
      return fulfillNoContent(route);
    }

    // 6. GET /users/me (auth)
    if (method === "GET" && path === "/users/me") {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      return fulfillJson(route, 200, {
        id: "user-1",
        email: user?.email ?? "",
        role: "PRIVATE",
        createdAt: "2026-12-01T10:00:00.000Z",
        updatedAt: "2026-12-01T10:00:00.000Z",
      });
    }

    // 6b. GET / PATCH /users/me/reminder-settings (auth)
    if (path === "/users/me/reminder-settings" && (method === "GET" || method === "PATCH")) {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      if (method === "PATCH") {
        Object.assign(reminderSettings, request.postDataJSON() as Partial<typeof reminderSettings>);
      }
      return fulfillJson(route, 200, reminderSettings);
    }

    // 7. GET /vehicles/lookup/1234567 (auth)
    if (method === "GET" && path === "/vehicles/lookup/1234567") {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      return fulfillJson(route, 200, { ...LOOKUP_FIXTURE, hasSchedule: true });
    }

    // 8. GET /vehicles/lookup/<anything else> (auth)
    if (method === "GET" && path.startsWith("/vehicles/lookup/")) {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      return fulfillJson(route, 404, { message: "Vehicle not found" });
    }

    // 9. GET /vehicles (auth)
    if (method === "GET" && path === "/vehicles") {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      return fulfillJson(route, 200, vehicle ? [vehicle] : []);
    }

    // 10. POST /vehicles (auth)
    if (method === "POST" && path === "/vehicles") {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      const b = asObject(body);
      vehicle = {
        ...VEHICLE_FIXTURE,
        currentKm: (b.currentKm as number | null | undefined) ?? null,
        lastServiceKm: (b.lastServiceKm as number | null | undefined) ?? null,
        lastServiceDate: (b.lastServiceDate as string | null | undefined) ?? null,
      };
      return fulfillJson(route, 201, vehicle);
    }

    // 11. GET /vehicles/veh-1 (auth)
    if (method === "GET" && path === "/vehicles/veh-1") {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      if (!vehicle) {
        return fulfillJson(route, 404, { message: "Vehicle not found" });
      }
      return fulfillJson(route, 200, vehicle);
    }

    // 12. PATCH /vehicles/veh-1 (auth)
    if (method === "PATCH" && path === "/vehicles/veh-1") {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      if (vehicle) {
        const b = asObject(body);
        if ("currentKm" in b) {
          vehicle.currentKm = b.currentKm as number | null;
        }
        if ("lastServiceKm" in b) {
          vehicle.lastServiceKm = b.lastServiceKm as number | null;
        }
        if ("lastServiceDate" in b) {
          vehicle.lastServiceDate = b.lastServiceDate as string | null;
        }
      }
      return fulfillJson(route, 200, vehicle);
    }

    // 13. DELETE /vehicles/veh-1 (auth)
    if (method === "DELETE" && path === "/vehicles/veh-1") {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      vehicle = null;
      records = [];
      return fulfillNoContent(route);
    }

    // 14. GET /vehicles/veh-1/next-services (auth)
    if (method === "GET" && path === "/vehicles/veh-1/next-services") {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      return fulfillJson(route, 200, NEXT_SERVICES_FIXTURE);
    }

    // 15. GET /vehicles/veh-1/service-records (auth)
    if (method === "GET" && path === "/vehicles/veh-1/service-records") {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      return fulfillJson(route, 200, [...records].reverse());
    }

    // 16. POST /vehicles/veh-1/service-records (auth)
    if (method === "POST" && path === "/vehicles/veh-1/service-records") {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      const b = asObject(body);
      const serviceKeys = Array.isArray(b.serviceKeys) ? (b.serviceKeys as string[]) : [];
      const created: FakeServiceRecord[] = serviceKeys.map((key, index) => {
        recordCounter += 1;
        return {
          id: `rec-${recordCounter}`,
          serviceKey: key,
          date: b.date as string,
          km: b.km as number,
          cost: index === 0 ? ((b.cost as number | null | undefined) ?? null) : null,
          notes: index === 0 ? ((b.notes as string | null | undefined) ?? null) : null,
          createdAt: "2026-12-01T10:00:00.000Z",
        };
      });
      records.push(...created);
      return fulfillJson(route, 201, created);
    }

    // 17. DELETE /vehicles/veh-1/service-records/<id> (auth)
    if (method === "DELETE" && path.startsWith("/vehicles/veh-1/service-records/")) {
      if (!isAuthorized(route)) {
        return fulfillJson(route, 401, { message: "Unauthorized" });
      }
      const id = path.slice("/vehicles/veh-1/service-records/".length);
      records = records.filter((record) => record.id !== id);
      return fulfillNoContent(route);
    }

    // 18. anything else
    unexpected.push(recorded);
    return fulfillJson(route, 501, { message: "Not implemented in the fake API" });
  });

  return { requests, unexpected };
}
