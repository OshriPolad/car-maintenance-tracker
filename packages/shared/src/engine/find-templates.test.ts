import { describe, expect, it } from "vitest";
import { findTemplatesForVehicle } from "./find-templates";
import type { ServiceTemplate } from "../types";

const templates: ServiceTemplate[] = [
  {
    id: "t1",
    make: "Kia",
    model: "Picanto",
    vehicleType: "CAR",
    yearFrom: 2017,
    yearTo: 2020,
    fuelType: "PETROL",
    serviceKey: "oil-change",
    name: "Oil change (2017-2020)",
    intervalKm: 15000,
    intervalMonths: 12,
    firstAtKm: null,
    actions: ["Replace oil"],
    parts: [],
    costMin: 365,
    costMax: 975,
    verified: false,
    source: "Manual 2017",
  },
  {
    id: "t2",
    make: "Kia",
    model: "Picanto",
    vehicleType: "CAR",
    yearFrom: 2021,
    yearTo: 2024,
    fuelType: "PETROL",
    serviceKey: "oil-change",
    name: "Oil change (2021-2024)",
    intervalKm: 15000,
    intervalMonths: 12,
    firstAtKm: null,
    actions: ["Replace oil"],
    parts: [],
    costMin: 520,
    costMax: 975,
    verified: false,
    source: "Manual 2021",
  },
  {
    id: "t3",
    make: "Toyota",
    model: "Corolla",
    vehicleType: "CAR",
    yearFrom: 2019,
    yearTo: 2026,
    fuelType: "HYBRID",
    serviceKey: "oil-change",
    name: "Hybrid oil change",
    intervalKm: 15000,
    intervalMonths: 12,
    firstAtKm: null,
    actions: ["Replace oil"],
    parts: [],
    costMin: 520,
    costMax: 1134,
    verified: false,
    source: "Toyota Manual",
  },
];

describe("findTemplatesForVehicle", () => {
  it("matches make and model case-insensitively within the right year range", () => {
    const matched = findTemplatesForVehicle(
      { make: "  kia ", model: "PICANTO", year: 2022, fuelType: "PETROL" },
      templates,
    );
    expect(matched).toHaveLength(1);
    expect(matched[0].id).toBe("t2");
  });

  it("distinguishes between different year ranges of the same model", () => {
    const older = findTemplatesForVehicle(
      { make: "Kia", model: "Picanto", year: 2018, fuelType: "PETROL" },
      templates,
    );
    expect(older).toHaveLength(1);
    expect(older[0].id).toBe("t1");
  });

  it("returns an empty array when fuelType, year, or model does not match", () => {
    expect(
      findTemplatesForVehicle(
        { make: "Toyota", model: "Corolla", year: 2021, fuelType: "PETROL" },
        templates,
      ),
    ).toEqual([]);

    expect(
      findTemplatesForVehicle(
        { make: "Kia", model: "Picanto", year: 2015, fuelType: "PETROL" },
        templates,
      ),
    ).toEqual([]);

    expect(
      findTemplatesForVehicle(
        { make: "Mazda", model: "3", year: 2020, fuelType: "PETROL" },
        templates,
      ),
    ).toEqual([]);
  });
});
