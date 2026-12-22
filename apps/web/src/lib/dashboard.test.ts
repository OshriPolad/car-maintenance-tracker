import type { DueStatus, ServiceTemplateItem, VehicleResponse } from "@cmt/shared";
import { describe, expect, it } from "vitest";
import { needsAttention, nextVisitOf, sortDashboard, type DashboardEntry } from "./dashboard";
import type { NextServicesData, ScheduledService } from "./services";

// Made-up test data, not real maintenance facts.
const VEHICLE_A: VehicleResponse = {
  id: "a",
  plate: "1234567",
  make: "Hyundai",
  model: "i20",
  year: 2019,
  vehicleType: "CAR",
  fuelType: "PETROL",
  currentKm: 67000,
  kmUpdatedAt: "2026-12-01T10:00:00.000Z",
  lastServiceKm: null,
  lastServiceDate: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

const VEHICLE_B: VehicleResponse = {
  ...VEHICLE_A,
  id: "b",
  plate: "7654321",
  make: "Toyota",
  model: "Corolla",
  year: 2020,
  fuelType: "HYBRID",
  currentKm: 30000,
};

const OIL_ITEM: ServiceTemplateItem = {
  id: "oil-change",
  name: "החלפת שמן מנוע ומסנן שמן",
  intervalKm: 15000,
  intervalMonths: 12,
  actions: ["החלפת שמן"],
  parts: [],
  cost: { independentMin: 449, independentMax: 650 },
};

const PLUGS_ITEM: ServiceTemplateItem = {
  id: "spark-plugs",
  name: "החלפת מצתים",
  intervalKm: 60000,
  intervalMonths: null,
  actions: ["החלפת מצתים"],
  parts: [],
};

function scheduled(
  item: ServiceTemplateItem,
  status: DueStatus,
  dueAtKm: number | null = 75000,
): ScheduledService {
  return {
    item,
    dueAtKm,
    dueAtDate: null,
    status,
    costMin: null,
    costMax: null,
    verified: false,
  };
}

function matched(...services: ScheduledService[]): NextServicesData {
  return { match: "matched", templateName: "דגם לדוגמה", scheduled: services, askGarage: [] };
}

const NO_TEMPLATE: NextServicesData = {
  match: "no-template",
  templateName: null,
  scheduled: [],
  askGarage: [],
};

describe("nextVisitOf", () => {
  it("D1: returns null when there is no data yet", () => {
    expect(nextVisitOf(undefined)).toBeNull();
  });

  it("D2: returns null when the vehicle has no template", () => {
    expect(nextVisitOf(NO_TEMPLATE)).toBeNull();
  });

  it("D3: returns null when nothing is scheduled", () => {
    expect(nextVisitOf(matched())).toBeNull();
  });

  it("D4: groups the services due at the same km into one visit with a price", () => {
    const visit = nextVisitOf(matched(scheduled(OIL_ITEM, "ok"), scheduled(PLUGS_ITEM, "ok")));

    expect(visit).not.toBeNull();
    expect(visit?.dueAtKm).toBe(75000);
    expect(visit?.services).toHaveLength(2);
    expect(visit?.independent).toBe("₪449–650");
    expect(visit?.unpricedCount).toBe(1);
  });
});

describe("sortDashboard", () => {
  it("D5: puts an overdue vehicle before an ok one", () => {
    const a: DashboardEntry = { vehicle: VEHICLE_A, data: matched(scheduled(OIL_ITEM, "ok")) };
    const b: DashboardEntry = {
      vehicle: VEHICLE_B,
      data: matched(scheduled(OIL_ITEM, "overdue", 28000)),
    };

    expect(sortDashboard([a, b]).map((entry) => entry.vehicle.id)).toEqual(["b", "a"]);
  });

  it("D6: between two due-soon vehicles, the one with fewer km left comes first", () => {
    const a: DashboardEntry = {
      vehicle: VEHICLE_A,
      data: matched(scheduled(OIL_ITEM, "due-soon", 75000)), // 8,000 km left
    };
    const b: DashboardEntry = {
      vehicle: VEHICLE_B,
      data: matched(scheduled(OIL_ITEM, "due-soon", 30500)), // 500 km left
    };

    expect(sortDashboard([a, b]).map((entry) => entry.vehicle.id)).toEqual(["b", "a"]);
  });

  it("D7: puts a vehicle with no data after one that has a visit", () => {
    const a: DashboardEntry = { vehicle: VEHICLE_A, data: undefined };
    const b: DashboardEntry = { vehicle: VEHICLE_B, data: matched(scheduled(OIL_ITEM, "ok")) };

    expect(sortDashboard([a, b]).map((entry) => entry.vehicle.id)).toEqual(["b", "a"]);
  });

  it("D8: keeps the input order on a tie, and does not change the input", () => {
    const a: DashboardEntry = {
      vehicle: VEHICLE_A,
      data: matched(scheduled(OIL_ITEM, "ok", 75000)), // 8,000 km left
    };
    const b: DashboardEntry = {
      vehicle: VEHICLE_B,
      data: matched(scheduled(OIL_ITEM, "ok", 38000)), // 8,000 km left
    };
    const input = [a, b];

    expect(sortDashboard(input).map((entry) => entry.vehicle.id)).toEqual(["a", "b"]);
    expect(input).toEqual([a, b]);
    expect(input[0]).toBe(a);
    expect(input[1]).toBe(b);
  });
});

describe("needsAttention", () => {
  it("D9: keeps only the vehicles that are overdue or due soon", () => {
    const a: DashboardEntry = { vehicle: VEHICLE_A, data: matched(scheduled(OIL_ITEM, "ok")) };
    const b: DashboardEntry = {
      vehicle: VEHICLE_B,
      data: matched(scheduled(OIL_ITEM, "overdue", 28000)),
    };

    expect(needsAttention([a, b]).map((entry) => entry.vehicle.id)).toEqual(["b"]);
  });

  it("D10: ignores a vehicle that is ok and one that has no template", () => {
    const a: DashboardEntry = { vehicle: VEHICLE_A, data: matched(scheduled(OIL_ITEM, "ok")) };
    const b: DashboardEntry = { vehicle: VEHICLE_B, data: NO_TEMPLATE };

    expect(needsAttention([a, b])).toEqual([]);
  });
});
