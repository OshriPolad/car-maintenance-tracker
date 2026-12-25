import { describe, expect, it } from "vitest";
import { planServiceReminder, planTestReminder, planUpdateKmReminder } from "./reminders";
import type { NextService, ServiceTemplateItem } from "../types";

function item(id: string, name: string): ServiceTemplateItem {
  return {
    id,
    name,
    intervalKm: 15000,
    intervalMonths: 12,
    actions: [],
    parts: [],
    verified: false,
  };
}

function next(
  id: string,
  status: NextService["status"],
  dueAtKm: number | null,
  dueAtDate: string | null,
  cost: [number, number] | null = null,
): NextService {
  return {
    item: item(id, `name-${id}`),
    dueAtKm,
    dueAtDate,
    status,
    costMin: cost ? cost[0] : null,
    costMax: cost ? cost[1] : null,
    verified: false,
  };
}

describe("planServiceReminder", () => {
  it("returns null when every service is ok", () => {
    expect(planServiceReminder([next("oil-change", "ok", 30000, "2027-06-01")])).toBeNull();
    expect(planServiceReminder([])).toBeNull();
  });

  it("lists due-soon and overdue services and leaves the ok ones out", () => {
    const plan = planServiceReminder([
      next("oil-change", "overdue", 30000, "2026-05-01", [400, 800]),
      next("cabin-filter", "due-soon", 30500, null),
      next("spark-plugs", "ok", 160000, null),
    ]);
    expect(plan).not.toBeNull();
    expect(plan!.type).toBe("SERVICE");
    expect(plan!.services.map((s) => s.name)).toEqual(["name-oil-change", "name-cabin-filter"]);
    expect(plan!.services[0]).toMatchObject({ overdue: true, costMin: 400, costMax: 800 });
    expect(plan!.services[1].overdue).toBe(false);
    expect(plan!.dueKm).toBe(30000);
    expect(plan!.dueDate).toBe("2026-05-01");
  });

  it("builds the same key whatever the order of the services", () => {
    const a = next("oil-change", "overdue", 30000, "2026-05-01");
    const b = next("cabin-filter", "due-soon", 30500, null);
    const first = planServiceReminder([a, b])!.targetKey;
    const second = planServiceReminder([b, a])!.targetKey;
    expect(first).toBe(second);
    expect(first).toBe("service:cabin-filter@30500/-|oil-change@30000/2026-05-01");
  });

  it("changes the key when a service is logged and its due point moves", () => {
    const before = planServiceReminder([next("oil-change", "due-soon", 30000, "2026-07-01")])!;
    const after = planServiceReminder([next("oil-change", "due-soon", 45000, "2027-07-01")])!;
    expect(before.targetKey).not.toBe(after.targetKey);
  });

  it("changes the key when a second service becomes due", () => {
    const one = planServiceReminder([next("oil-change", "due-soon", 30000, null)])!;
    const two = planServiceReminder([
      next("oil-change", "due-soon", 30000, null),
      next("air-filter", "due-soon", 30000, null),
    ])!;
    expect(one.targetKey).not.toBe(two.targetKey);
  });

  it("keeps null date and km when no due service has them", () => {
    const plan = planServiceReminder([next("oil-change", "due-soon", 30000, null)])!;
    expect(plan.dueDate).toBeNull();
    expect(plan.dueKm).toBe(30000);
  });
});

describe("planTestReminder", () => {
  const now = new Date("2026-12-25T06:00:00.000Z");

  it("returns null for an unknown or unreadable date", () => {
    expect(planTestReminder(null, now)).toBeNull();
    expect(planTestReminder("not a date", now)).toBeNull();
  });

  it("returns null more than 30 days ahead and after the test expired", () => {
    expect(planTestReminder("2027-01-25T00:00:00.000Z", now)).toBeNull(); // 31 days
    expect(planTestReminder("2026-12-24T00:00:00.000Z", now)).toBeNull(); // yesterday
  });

  it("uses the 30-day window from 30 down to 8 days", () => {
    const at30 = planTestReminder("2027-01-24T00:00:00.000Z", now)!;
    expect(at30).toMatchObject({ type: "TEST", window: 30, daysLeft: 30, dueDate: "2027-01-24" });
    expect(at30.targetKey).toBe("test:2027-01-24:30d");
    expect(planTestReminder("2027-01-02T00:00:00.000Z", now)!.window).toBe(30); // 8 days
  });

  it("uses the 7-day follow-up window from 7 days down to the last day", () => {
    const at7 = planTestReminder("2027-01-01T00:00:00.000Z", now)!;
    expect(at7).toMatchObject({ window: 7, daysLeft: 7 });
    expect(at7.targetKey).toBe("test:2027-01-01:7d");
    expect(planTestReminder("2026-12-25T00:00:00.000Z", now)!).toMatchObject({
      window: 7,
      daysLeft: 0,
    });
  });

  it("keeps one key through a window, so the daily job sends once per window", () => {
    const day1 = planTestReminder("2027-01-20T00:00:00.000Z", new Date("2026-12-25T06:00:00Z"))!;
    const day2 = planTestReminder("2027-01-20T00:00:00.000Z", new Date("2026-12-26T06:00:00Z"))!;
    expect(day1.targetKey).toBe(day2.targetKey);
  });

  it("gets a new key when the registry date moves after a renewal", () => {
    const before = planTestReminder("2027-01-01T00:00:00.000Z", now)!;
    expect(planTestReminder("2028-01-01T00:00:00.000Z", now)).toBeNull();
    expect(before.targetKey).toContain("2027-01-01");
  });
});

describe("planUpdateKmReminder", () => {
  const now = new Date("2026-12-25T06:00:00.000Z");

  it("returns null while the mileage is less than 30 days old, or the date is unreadable", () => {
    expect(planUpdateKmReminder("2026-12-01T10:00:00.000Z", now)).toBeNull(); // 23 days
    expect(planUpdateKmReminder("2026-11-25T07:00:00.000Z", now)).toBeNull(); // 29 days, 23 hours
    expect(planUpdateKmReminder("not a date", now)).toBeNull();
  });

  it("asks for an update from day 30", () => {
    const plan = planUpdateKmReminder("2026-11-25T06:00:00.000Z", now)!;
    expect(plan).toMatchObject({
      type: "UPDATE_KM",
      daysSinceUpdate: 30,
      dueDate: null,
      dueKm: null,
    });
    expect(plan.targetKey).toBe("update-km:2026-11-25:1");
  });

  it("keeps one key for 30 days, then asks again", () => {
    const updated = "2026-10-01T06:00:00.000Z";
    const day40 = planUpdateKmReminder(updated, new Date("2026-11-10T06:00:00.000Z"))!;
    const day59 = planUpdateKmReminder(updated, new Date("2026-11-29T06:00:00.000Z"))!;
    const day60 = planUpdateKmReminder(updated, new Date("2026-11-30T06:00:00.000Z"))!;
    expect(day40.targetKey).toBe(day59.targetKey);
    expect(day60.targetKey).not.toBe(day59.targetKey);
    expect(day60.targetKey).toBe("update-km:2026-10-01:2");
  });

  it("starts a new key after the owner updates the mileage", () => {
    const before = planUpdateKmReminder("2026-10-01T06:00:00.000Z", now)!;
    const after = planUpdateKmReminder("2026-11-20T06:00:00.000Z", now)!;
    expect(before.targetKey).not.toBe(after.targetKey);
  });
});
