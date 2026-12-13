import { validateAllTemplates, validateTemplateObject } from "./validate-templates";

describe("validate-templates", () => {
  it("validates every production service template JSON file", () => {
    const results = validateAllTemplates();
    // 27 files today; the count only grows when a vehicle is added.
    expect(results.length).toBeGreaterThanOrEqual(27);

    const failures = results.filter((r) => r.errors.length > 0);
    expect(failures).toEqual([]);
  });

  it("catches invalid enums, year ranges, intervals, and unknown sourceIds", () => {
    const res = validateTemplateObject("bad.json", {
      make: "Test",
      model: "Model",
      vehicleType: "TRUCK",
      yearFrom: 2025,
      yearTo: 2020,
      engine: { fuelType: "HYDROGEN" },
      collectedBy: "Ilay",
      verified: false,
      status: "DRAFT",
      sources: [{ id: "s1", title: "Manual" }],
      services: [
        {
          id: "oil-change",
          name: "Oil",
          intervalKm: -500,
          intervalMonths: 0,
          actions: [],
          parts: [],
          sourcesCount: 1,
          sourceIds: ["s99"],
        },
        {
          id: "oil-change",
          name: "Duplicate",
          intervalKm: 10000,
          intervalMonths: null,
          actions: [],
          parts: [],
          sourcesCount: 0,
          sourceIds: ["s1"],
        },
      ],
    });

    expect(res.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("vehicleType"),
        expect.stringContaining("yearFrom"),
        expect.stringContaining("engine.fuelType"),
        expect.stringContaining("intervalKm"),
        expect.stringContaining("intervalMonths"),
        expect.stringContaining("unknown sourceId 's99'"),
        expect.stringContaining("Duplicate service id 'oil-change'"),
      ]),
    );
  });
});
