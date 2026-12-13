import type { ServiceRecordResponse } from "@cmt/shared";
import { describe, expect, it } from "vitest";
import {
  describeDueDate,
  describeKmLeft,
  formatDay,
  formatPart,
  formatPriceRange,
  groupVisits,
  priceLines,
  sortScheduled,
  totalCost,
} from "./serviceDisplay";
import type { ScheduledService } from "./services";

function service(
  id: string,
  status: ScheduledService["status"],
  dueAtKm: number | null,
): ScheduledService {
  return {
    item: { id, name: id, intervalKm: 10000, intervalMonths: null, actions: [], parts: [] },
    dueAtKm,
    dueAtDate: null,
    status,
    costMin: null,
    costMax: null,
    verified: false,
  };
}

function record(id: string, date: string, km: number, cost: number | null): ServiceRecordResponse {
  return { id, serviceKey: id, date, km, cost, notes: null, createdAt: "2026-12-13T10:00:00.000Z" };
}

describe("sortScheduled", () => {
  it("puts overdue first, then due soon, then ok, nearest km first inside a group", () => {
    const sorted = sortScheduled([
      service("ok-near", "ok", 90000),
      service("overdue-far", "overdue", 60000),
      service("soon", "due-soon", 86000),
      service("overdue-near", "overdue", 80000),
      service("ok-none", "ok", null),
    ]);
    expect(sorted.map((s) => s.item.id)).toEqual([
      "overdue-far",
      "overdue-near",
      "soon",
      "ok-near",
      "ok-none",
    ]);
  });

  it("does not change the list it receives", () => {
    const input = [service("b", "ok", 2), service("a", "overdue", 1)];
    sortScheduled(input);
    expect(input.map((s) => s.item.id)).toEqual(["b", "a"]);
  });
});

describe("describeKmLeft", () => {
  it("says how many km are left", () => {
    expect(describeKmLeft(93000, 85000)).toBe("בעוד 8,000 ק״מ");
  });

  it("says how many km late the service is", () => {
    expect(describeKmLeft(83000, 85000)).toBe("באיחור של 2,000 ק״מ");
  });

  it("says it is time when the km is reached, and nothing without a km interval", () => {
    expect(describeKmLeft(85000, 85000)).toBe("הגיע הזמן");
    expect(describeKmLeft(null, 85000)).toBeNull();
  });
});

describe("describeDueDate", () => {
  it("shows the day", () => {
    expect(describeDueDate("2027-03-01")).toBe("עד 1.3.2027");
  });

  it("returns null without a valid date", () => {
    expect(describeDueDate(null)).toBeNull();
    expect(describeDueDate("not a date")).toBeNull();
  });
});

describe("formatPriceRange", () => {
  it("shows a range, a single price, or nothing", () => {
    expect(formatPriceRange(250, 400)).toBe("₪250–400");
    expect(formatPriceRange(300, 300)).toBe("₪300");
    expect(formatPriceRange(null, null)).toBeNull();
    expect(formatPriceRange(undefined, undefined)).toBeNull();
  });

  it("uses the only known side as a single price", () => {
    expect(formatPriceRange(250, null)).toBe("₪250");
    expect(formatPriceRange(null, 400)).toBe("₪400");
  });
});

describe("priceLines", () => {
  it("splits independent and authorized garage prices", () => {
    const s = service("a", "ok", 1);
    s.item.cost = {
      independentMin: 250,
      independentMax: 400,
      authorizedMin: 450,
      authorizedMax: 700,
    };
    expect(priceLines(s)).toEqual({
      independent: "₪250–400",
      authorized: "₪450–700",
      general: null,
    });
  });

  it("falls back to the general range when the template has no split", () => {
    const s = service("a", "ok", 1);
    s.costMin = 100;
    s.costMax = 200;
    expect(priceLines(s)).toEqual({ independent: null, authorized: null, general: "₪100–200" });
  });
});

describe("groupVisits", () => {
  it("groups records with the same date and km, newest visit first", () => {
    const visits = groupVisits([
      record("a", "2026-01-10", 60000, 300),
      record("b", "2026-03-01", 70000, 500),
      record("c", "2026-03-01", 70000, 500),
    ]);
    expect(visits.map((v) => [v.date, v.records.length])).toEqual([
      ["2026-03-01", 2],
      ["2026-01-10", 1],
    ]);
  });

  it("counts the cost of a visit once, even if every record carries it", () => {
    const visits = groupVisits([
      record("b", "2026-03-01", 70000, 500),
      record("c", "2026-03-01", 70000, 500),
    ]);
    expect(visits[0]?.cost).toBe(500);
  });

  it("uses null for a visit with no cost", () => {
    expect(groupVisits([record("a", "2026-01-10", 60000, null)])[0]?.cost).toBeNull();
  });

  it("sorts two visits on the same day by km, highest first", () => {
    const visits = groupVisits([
      record("a", "2026-03-01", 70000, null),
      record("b", "2026-03-01", 71000, null),
    ]);
    expect(visits.map((v) => v.km)).toEqual([71000, 70000]);
  });
});

describe("totalCost", () => {
  it("adds the cost of every visit and ignores visits without a cost", () => {
    const visits = groupVisits([
      record("a", "2026-01-10", 60000, 300),
      record("b", "2026-03-01", 70000, null),
      record("c", "2026-04-01", 75000, 450),
    ]);
    expect(totalCost(visits)).toBe(750);
  });
});

describe("formatDay", () => {
  it("formats a date-only value without shifting the day", () => {
    expect(formatDay("2026-03-01")).toBe("1.3.2026");
  });
});

describe("formatPart", () => {
  it("shows the quantity and unit when known", () => {
    expect(formatPart({ name: "שמן מנוע", quantity: 4, unit: "ליטר" })).toBe("שמן מנוע (4 ליטר)");
    expect(formatPart({ name: "מסנן שמן", quantity: 1 })).toBe("מסנן שמן (1)");
  });

  it("shows only the name when the quantity is unknown", () => {
    expect(formatPart({ name: "נוזל בלמים", quantity: null })).toBe("נוזל בלמים");
  });
});
