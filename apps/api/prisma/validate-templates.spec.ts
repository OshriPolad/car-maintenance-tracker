import { validateAllTemplates, validateTemplateObject } from "./validate-templates";

function baseFile(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    make: "Test",
    model: "Model",
    registry: { makes: ["TEST"], models: ["MODEL"] },
    vehicleType: "CAR",
    yearFrom: 2015,
    yearTo: 2018,
    engine: { fuelType: "PETROL" },
    collectedBy: "test",
    verified: false,
    status: "DRAFT",
    sources: [{ id: "s1", title: "Manual" }],
    services: [
      {
        id: "oil-change",
        name: "Oil change",
        intervalKm: 15000,
        intervalMonths: 12,
        actions: [],
        parts: [],
        sourcesCount: 1,
        sourceIds: ["s1"],
      },
      {
        id: "air-filter",
        name: "Air filter",
        intervalKm: 30000,
        intervalMonths: null,
        actions: [],
        parts: [],
        sourcesCount: 1,
        sourceIds: ["s1"],
      },
      {
        id: "gear-oil",
        name: "Gear oil",
        intervalKm: null,
        intervalMonths: null,
        actions: [],
        parts: [],
        sourcesCount: 1,
        sourceIds: ["s1"],
      },
    ],
    ...overrides,
  };
}

function goodVerification(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    checkedBy: "Ilay",
    checkedOn: "2026-12-20",
    evidence: [
      {
        id: "e1",
        type: "service-booklet",
        vehicleYear: 2016,
        receivedOn: "2026-12-19",
        heldBy: "Oshri",
        pages: "service table",
      },
    ],
    services: [
      { serviceId: "oil-change", result: "confirmed", evidenceIds: ["e1"] },
      { serviceId: "air-filter", result: "confirmed", evidenceIds: ["e1"] },
      { serviceId: "gear-oil", result: "not-in-evidence", evidenceIds: [] },
    ],
    ...overrides,
  };
}

describe("validate-templates", () => {
  it("V28: validates every production service template JSON file", () => {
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

  it("V1: baseFile() has no errors", () => {
    expect(validateTemplateObject("test.json", baseFile()).errors).toEqual([]);
  });

  it("V2: verified true without verification fails", () => {
    const res = validateTemplateObject("test.json", baseFile({ verified: true }));
    expect(res.errors).toContain("'verified' is true but 'verification' is missing");
  });

  it("V3: verified true with goodVerification() passes", () => {
    const res = validateTemplateObject(
      "test.json",
      baseFile({ verified: true, verification: goodVerification() }),
    );
    expect(res.errors).toEqual([]);
  });

  it("V4: verified false with goodVerification() passes", () => {
    const res = validateTemplateObject("test.json", baseFile({ verification: goodVerification() }));
    expect(res.errors).toEqual([]);
  });

  it("V5: verification must be an object", () => {
    const res = validateTemplateObject("test.json", baseFile({ verification: "yes" }));
    expect(res.errors).toContain("'verification' must be an object");
  });

  it("V6: empty checkedBy fails", () => {
    const res = validateTemplateObject(
      "test.json",
      baseFile({ verification: goodVerification({ checkedBy: "" }) }),
    );
    expect(res.errors).toContain("verification.checkedBy is missing or empty");
  });

  it("V7: checkedOn wrong format fails", () => {
    const res = validateTemplateObject(
      "test.json",
      baseFile({ verification: goodVerification({ checkedOn: "20/12/2026" }) }),
    );
    expect(res.errors).toContain("verification.checkedOn must be a date in the form YYYY-MM-DD");
  });

  it("V8: checkedOn invalid calendar date fails", () => {
    const res = validateTemplateObject(
      "test.json",
      baseFile({ verification: goodVerification({ checkedOn: "2026-02-30" }) }),
    );
    expect(res.errors).toContain("verification.checkedOn must be a date in the form YYYY-MM-DD");
  });

  it("V9: empty evidence array fails", () => {
    const res = validateTemplateObject(
      "test.json",
      baseFile({ verification: goodVerification({ evidence: [] }) }),
    );
    expect(res.errors).toContain("verification.evidence must be a non-empty array");
  });

  it("V10: duplicate evidence id fails", () => {
    const v = goodVerification();
    const ev = (v.evidence as Array<Record<string, unknown>>)[0];
    v.evidence = [ev, { ...ev }];
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain("Duplicate evidence id 'e1' in 'verification.evidence'");
  });

  it("V11: invalid evidence type fails", () => {
    const v = goodVerification();
    (v.evidence as Array<Record<string, unknown>>)[0] = {
      ...(v.evidence as Array<Record<string, unknown>>)[0],
      type: "photo",
    };
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain(
      "verification.evidence[0] has invalid 'type': photo (expected service-booklet | invoice | importer-document)",
    );
  });

  it("V12: evidence vehicleYear outside range fails", () => {
    const v = goodVerification();
    (v.evidence as Array<Record<string, unknown>>)[0] = {
      ...(v.evidence as Array<Record<string, unknown>>)[0],
      vehicleYear: 2019,
    };
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain(
      "verification.evidence[0] 'vehicleYear' must be an integer between 2015 and 2018",
    );
  });

  it("V13a: evidence vehicleYear equal to yearFrom passes", () => {
    const v = goodVerification();
    (v.evidence as Array<Record<string, unknown>>)[0] = {
      ...(v.evidence as Array<Record<string, unknown>>)[0],
      vehicleYear: 2015,
    };
    expect(validateTemplateObject("test.json", baseFile({ verification: v })).errors).toEqual([]);
  });

  it("V13b: evidence vehicleYear equal to yearTo passes", () => {
    const v = goodVerification();
    (v.evidence as Array<Record<string, unknown>>)[0] = {
      ...(v.evidence as Array<Record<string, unknown>>)[0],
      vehicleYear: 2018,
    };
    expect(validateTemplateObject("test.json", baseFile({ verification: v })).errors).toEqual([]);
  });

  it("V14: evidence missing heldBy fails", () => {
    const v = goodVerification();
    const ev = { ...(v.evidence as Array<Record<string, unknown>>)[0] };
    delete ev.heldBy;
    v.evidence = [ev];
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain("verification.evidence[0] is missing 'heldBy'");
  });

  it("V15: unknown serviceId in verification.services fails", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>).push({
      serviceId: "brakes",
      result: "confirmed",
      evidenceIds: ["e1"],
    });
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain("verification.services[3] references unknown service 'brakes'");
  });

  it("V16: missing service in verification.services fails", () => {
    const v = goodVerification();
    v.services = (v.services as Array<Record<string, unknown>>).filter(
      (s) => s.serviceId !== "gear-oil",
    );
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain("verification.services is missing service 'gear-oil'");
  });

  it("V17: duplicate serviceId in verification.services fails", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>).push({
      serviceId: "oil-change",
      result: "confirmed",
      evidenceIds: ["e1"],
    });
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain("Duplicate service 'oil-change' in 'verification.services'");
  });

  it("V18: invalid result fails", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>)[0] = {
      serviceId: "oil-change",
      result: "ok",
      evidenceIds: ["e1"],
    };
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain("verification.services[0] (oil-change) has invalid 'result': ok");
  });

  it("V19: confirmed with empty evidenceIds fails", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>)[0] = {
      serviceId: "oil-change",
      result: "confirmed",
      evidenceIds: [],
    };
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain(
      "verification.services[0] (oil-change) needs at least one known evidence id",
    );
  });

  it("V20: confirmed with unknown evidenceId fails", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>)[0] = {
      serviceId: "oil-change",
      result: "confirmed",
      evidenceIds: ["e9"],
    };
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain(
      "verification.services[0] (oil-change) needs at least one known evidence id",
    );
  });

  it("V21: not-in-evidence with non-empty evidenceIds fails", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>)[2] = {
      serviceId: "gear-oil",
      result: "not-in-evidence",
      evidenceIds: ["e1"],
    };
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain(
      "verification.services[2] (gear-oil) must have empty 'evidenceIds' when the result is not-in-evidence",
    );
  });

  it("V22: corrected without previous fails", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>)[0] = {
      serviceId: "oil-change",
      result: "corrected",
      evidenceIds: ["e1"],
    };
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain(
      "verification.services[0] (oil-change) 'previous' must hold intervalKm, intervalMonths and firstAtKm",
    );
  });

  it("V23: corrected with valid previous passes", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>)[0] = {
      serviceId: "oil-change",
      result: "corrected",
      evidenceIds: ["e1"],
      previous: { intervalKm: 10000, intervalMonths: 12, firstAtKm: null },
    };
    expect(validateTemplateObject("test.json", baseFile({ verification: v })).errors).toEqual([]);
  });

  it("V24: confirmed with previous fails", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>)[0] = {
      serviceId: "oil-change",
      result: "confirmed",
      evidenceIds: ["e1"],
      previous: { intervalKm: 10000, intervalMonths: 12, firstAtKm: null },
    };
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain(
      "verification.services[0] (oil-change) may have 'previous' only when the result is corrected",
    );
  });

  it("V25: confirmed on a service with no interval fails", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>)[2] = {
      serviceId: "gear-oil",
      result: "confirmed",
      evidenceIds: ["e1"],
    };
    const res = validateTemplateObject("test.json", baseFile({ verification: v }));
    expect(res.errors).toContain(
      "verification.services[2] (gear-oil) is confirmed but the service has no interval",
    );
  });

  it("V26: verified true with unchecked service that has interval fails", () => {
    const v = goodVerification();
    (v.services as Array<Record<string, unknown>>)[1] = {
      serviceId: "air-filter",
      result: "not-in-evidence",
      evidenceIds: [],
    };
    const res = validateTemplateObject("test.json", baseFile({ verified: true, verification: v }));
    expect(res.errors).toContain(
      "'verified' is true but service 'air-filter' was not checked against evidence",
    );
  });

  it("V27: verified true when no service has an interval fails", () => {
    const file = baseFile({
      verified: true,
      services: [
        {
          id: "gear-oil",
          name: "Gear oil",
          intervalKm: null,
          intervalMonths: null,
          actions: [],
          parts: [],
          sourcesCount: 1,
          sourceIds: ["s1"],
        },
      ],
      verification: goodVerification({
        services: [{ serviceId: "gear-oil", result: "not-in-evidence", evidenceIds: [] }],
      }),
    });
    const res = validateTemplateObject("test.json", file);
    expect(res.errors).toContain("'verified' is true but no service has an interval");
  });

  it("V28: model codes and strict names pass; strict names may stand alone", () => {
    const withBoth = baseFile({
      registry: {
        makes: ["TEST"],
        models: ["MODEL X"],
        modelCodes: ["ABC12"],
        strictModels: ["MODEL"],
      },
    });
    expect(validateTemplateObject("test.json", withBoth).errors).toEqual([]);

    const strictOnly = baseFile({
      registry: { makes: ["TEST"], models: [], modelCodes: ["ABC12"], strictModels: ["MODEL"] },
    });
    expect(validateTemplateObject("test.json", strictOnly).errors).toEqual([]);
  });

  it("V29: strict names without model codes fail", () => {
    const res = validateTemplateObject(
      "test.json",
      baseFile({ registry: { makes: ["TEST"], models: ["MODEL X"], strictModels: ["MODEL"] } }),
    );
    expect(res.errors).toContain("[test.json] 'registry.strictModels' needs 'registry.modelCodes'");
  });

  it("V30: an empty models list without strict names fails", () => {
    const res = validateTemplateObject(
      "test.json",
      baseFile({ registry: { makes: ["TEST"], models: [] } }),
    );
    expect(res.errors.some((e) => e.includes("'registry.models' must be a non-empty array"))).toBe(
      true,
    );
  });

  it("V31: strict years pass inside the year range with codes, fail outside it or without codes", () => {
    const ok = baseFile({
      yearFrom: 2019,
      yearTo: 2021,
      registry: { makes: ["TEST"], models: ["MODEL"], engineCodes: ["ABC"], strictYears: [2021] },
    });
    expect(validateTemplateObject("test.json", ok).errors).toEqual([]);

    const outside = baseFile({
      yearFrom: 2019,
      yearTo: 2021,
      registry: { makes: ["TEST"], models: ["MODEL"], engineCodes: ["ABC"], strictYears: [2022] },
    });
    expect(
      validateTemplateObject("test.json", outside).errors.some((e) =>
        e.includes("'registry.strictYears' must be a non-empty array of years"),
      ),
    ).toBe(true);

    const noCodes = baseFile({
      yearFrom: 2019,
      yearTo: 2021,
      registry: { makes: ["TEST"], models: ["MODEL"], strictYears: [2021] },
    });
    expect(validateTemplateObject("test.json", noCodes).errors).toContain(
      "[test.json] 'registry.strictYears' needs 'registry.modelCodes' or 'registry.engineCodes'",
    );
  });
});
