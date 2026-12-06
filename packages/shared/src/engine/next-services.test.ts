import { describe, expect, it } from "vitest";
import { getNextServices } from "./next-services";
import type { ServiceTemplate, ServiceTemplateItem } from "../types";

const oilChange: ServiceTemplateItem = {
  id: "oil-change",
  name: "Oil change",
  intervalKm: 15000,
  intervalMonths: 12,
  actions: ["Replace oil", "Replace oil filter"],
  parts: [],
  costMin: 400,
  costMax: 800,
  verified: false,
};

const now = new Date("2026-06-01T00:00:00.000Z");

describe("getNextServices", () => {
  it("handles a brand-new vehicle with no service history", () => {
    const { scheduled, askGarage } = getNextServices({ currentKm: 2500 }, [oilChange], [], {
      now,
    });
    expect(askGarage).toEqual([]);
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].dueAtKm).toBe(15000);
    expect(scheduled[0].dueAtDate).toBeNull();
    expect(scheduled[0].status).toBe("ok");
    expect(scheduled[0].costMin).toBe(400);
    expect(scheduled[0].costMax).toBe(800);
    expect(scheduled[0].verified).toBe(false);
  });

  it("handles early firstAtKm different from repeat intervalKm (e.g. Hyundai i10 & scooters)", () => {
    const i10Oil: ServiceTemplateItem = {
      id: "oil-change",
      name: "Oil change",
      firstAtKm: 15000,
      intervalKm: 20000,
      intervalMonths: 12,
      actions: ["Replace oil"],
      parts: [],
    };

    const beforeFirst = getNextServices({ currentKm: 10000 }, [i10Oil], [], { now });
    expect(beforeFirst.scheduled[0].dueAtKm).toBe(15000);

    const afterFirst = getNextServices(
      { currentKm: 22000 },
      [i10Oil],
      [{ serviceKey: "oil-change", date: "2026-01-01", km: 15000 }],
      { now },
    );
    expect(afterFirst.scheduled[0].dueAtKm).toBe(35000);
    expect(afterFirst.scheduled[0].dueAtDate).toBe("2027-01-01");
  });

  it("handles late firstAtKm items (e.g. coolant first at 195,000 km, then every 90,000 km)", () => {
    const coolant: ServiceTemplateItem = {
      id: "coolant",
      name: "Engine coolant",
      firstAtKm: 195000,
      intervalKm: 90000,
      intervalMonths: 60,
      actions: ["Flush coolant"],
      parts: [],
    };

    const initial = getNextServices({ currentKm: 80000 }, [coolant], [], { now });
    expect(initial.scheduled[0].dueAtKm).toBe(195000);
    expect(initial.scheduled[0].status).toBe("ok");

    const afterFirst = getNextServices(
      { currentKm: 210000 },
      [coolant],
      [{ serviceKey: "coolant", date: "2025-06-01", km: 195000 }],
      { now },
    );
    expect(afterFirst.scheduled[0].dueAtKm).toBe(285000);
    expect(afterFirst.scheduled[0].dueAtDate).toBe("2030-06-01");
  });

  it("handles time-only and km-only intervals", () => {
    const brakeFluidTimeOnly: ServiceTemplateItem = {
      id: "brake-fluid",
      name: "Brake fluid",
      intervalKm: null,
      intervalMonths: 24,
      actions: ["Replace brake fluid"],
      parts: [],
    };
    const sparkPlugsKmOnly: ServiceTemplateItem = {
      id: "spark-plugs",
      name: "Spark plugs",
      intervalKm: 60000,
      intervalMonths: null,
      actions: ["Replace spark plugs"],
      parts: [],
    };

    const { scheduled } = getNextServices(
      { currentKm: 25000 },
      [brakeFluidTimeOnly, sparkPlugsKmOnly],
      [{ serviceKey: "brake-fluid", date: "2024-06-15", km: 10000 }],
      { now },
    );

    const brake = scheduled.find((s) => s.item.id === "brake-fluid")!;
    expect(brake.dueAtKm).toBeNull();
    expect(brake.dueAtDate).toBe("2026-06-15");
    expect(brake.status).toBe("due-soon");

    const plugs = scheduled.find((s) => s.item.id === "spark-plugs")!;
    expect(plugs.dueAtKm).toBe(60000);
    expect(plugs.dueAtDate).toBeNull();
    expect(plugs.status).toBe("ok");
  });

  it("puts services with no km or time interval into askGarage without a due date", () => {
    const timingBelt: ServiceTemplateItem = {
      id: "timing-belt",
      name: "Timing belt",
      intervalKm: null,
      intervalMonths: null,
      actions: ["Inspect / replace timing belt"],
      parts: [],
      notes: "No official interval in manual; check with authorized garage.",
      costMin: 1200,
      costMax: 2500,
      verified: false,
    };

    const { scheduled, askGarage } = getNextServices(
      { currentKm: 90000 },
      [oilChange, timingBelt],
      [],
      { now },
    );

    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].item.id).toBe("oil-change");

    expect(askGarage).toHaveLength(1);
    expect(askGarage[0]).toEqual({
      item: timingBelt,
      askGarage: true,
      notes: "No official interval in manual; check with authorized garage.",
      costMin: 1200,
      costMax: 2500,
      verified: false,
    });
  });

  it("marks a service overdue by time even when km is well below threshold", () => {
    const { scheduled } = getNextServices(
      { currentKm: 16000 },
      [oilChange],
      [{ serviceKey: "oil-change", date: "2025-01-01", km: 15000 }],
      { now },
    );
    expect(scheduled[0].dueAtKm).toBe(30000);
    expect(scheduled[0].dueAtDate).toBe("2026-01-01");
    expect(scheduled[0].status).toBe("overdue");
  });

  it("handles unsorted history and ignores records not in the template", () => {
    const { scheduled } = getNextServices(
      { currentKm: 32000 },
      [oilChange],
      [
        { serviceKey: "oil-change", date: "2025-01-01", km: 15000 },
        { serviceKey: "unknown-repair", date: "2026-03-01", km: 31000 },
        { serviceKey: "oil-change", date: "2026-02-01", km: 30000 },
      ],
      { now },
    );

    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].dueAtKm).toBe(45000);
    expect(scheduled[0].dueAtDate).toBe("2027-02-01");
    expect(scheduled[0].status).toBe("ok");
  });

  it("accepts database ServiceTemplate rows directly and sorts overdue before ok", () => {
    const dbTemplates: ServiceTemplate[] = [
      {
        id: "row-1",
        make: "Toyota",
        model: "Corolla",
        vehicleType: "CAR",
        yearFrom: 2019,
        yearTo: 2026,
        fuelType: "HYBRID",
        serviceKey: "air-filter",
        name: "Air filter",
        intervalKm: 30000,
        intervalMonths: 24,
        firstAtKm: null,
        actions: ["Replace air filter"],
        parts: [],
        costMin: 150,
        costMax: 300,
        verified: false,
        source: "Toyota manual",
      },
      {
        id: "row-2",
        make: "Toyota",
        model: "Corolla",
        vehicleType: "CAR",
        yearFrom: 2019,
        yearTo: 2026,
        fuelType: "HYBRID",
        serviceKey: "oil-change",
        name: "Oil change",
        intervalKm: 15000,
        intervalMonths: 12,
        firstAtKm: null,
        actions: ["Change oil"],
        parts: [],
        costMin: 500,
        costMax: 900,
        verified: true,
        source: "Toyota manual",
      },
    ];

    const { scheduled } = getNextServices({ currentKm: 20000 }, dbTemplates, [], { now });
    expect(scheduled.map((s) => s.item.id)).toEqual(["oil-change", "air-filter"]);
    expect(scheduled[0].status).toBe("overdue");
    expect(scheduled[0].verified).toBe(true);
    expect(scheduled[1].status).toBe("ok");
  });
});
