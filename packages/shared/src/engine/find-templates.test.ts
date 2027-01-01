import { describe, expect, it } from "vitest";
import {
  findTemplatesForVehicle,
  hasListedModelCode,
  isEngineCompatible,
  isFuelCompatible,
  isModelCodeCompatible,
  passesStrictYear,
  normalizeRegistryText,
} from "./find-templates";
import type { ServiceTemplate } from "../types";

const templates: ServiceTemplate[] = [
  {
    id: "t1",
    make: "Kia",
    model: "Picanto",
    registryMakes: ["קיה"],
    registryModels: ["PICANTO"],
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
    registryMakes: ["קיה"],
    registryModels: ["PICANTO"],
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
    registryMakes: ["טויוטה"],
    registryModels: ["COROLLA", "COROLLA HYBRID"],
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
  {
    id: "t4",
    make: "Hyundai",
    model: "i20",
    registryMakes: ["יונדאי"],
    registryModels: ["I20"],
    vehicleType: "CAR",
    yearFrom: 2015,
    yearTo: 2020,
    fuelType: "PETROL",
    serviceKey: "oil-change",
    name: "i20 Oil change",
    intervalKm: 15000,
    intervalMonths: 12,
    firstAtKm: null,
    actions: ["Replace oil"],
    parts: [],
    costMin: 450,
    costMax: 850,
    verified: false,
    source: "Hyundai Manual",
  },
  {
    id: "t5",
    make: "Hyundai",
    model: "Elantra (CN7) Hybrid",
    registryMakes: ["יונדאי"],
    registryModels: ["ELANTRA HEV", "ELANTRA HYBRID"],
    vehicleType: "CAR",
    yearFrom: 2021,
    yearTo: 2026,
    fuelType: "HYBRID",
    serviceKey: "oil-change",
    name: "Elantra Hybrid Oil change",
    intervalKm: 15000,
    intervalMonths: 12,
    firstAtKm: null,
    actions: ["Replace oil"],
    parts: [],
    costMin: 500,
    costMax: 950,
    verified: false,
    source: "Hyundai CN7 Manual",
  },
];

describe("normalizeRegistryText", () => {
  it("trims, uppercases, and collapses spaces and dashes", () => {
    expect(normalizeRegistryText("  elantra--hev  ")).toBe("ELANTRA HEV");
    expect(normalizeRegistryText("יונדאי - טורקיה")).toBe("יונדאי טורקיה");
    expect(normalizeRegistryText("  i20  ")).toBe("I20");
  });
});

describe("findTemplatesForVehicle", () => {
  it("matches fallback exact make and model case-insensitively within the right year range", () => {
    const matched = findTemplatesForVehicle(
      { make: "  kia ", model: "PICANTO", year: 2022, fuelType: "PETROL" },
      templates,
    );
    expect(matched).toHaveLength(1);
    expect(matched[0].id).toBe("t2");
  });

  it("distinguishes between Picanto year splits (2017-2020 vs 2021-2024) using registry names", () => {
    const older = findTemplatesForVehicle(
      { make: "קיה סלובקיה", model: "PICANTO", year: 2018, fuelType: "PETROL" },
      templates,
    );
    expect(older).toHaveLength(1);
    expect(older[0].id).toBe("t1");

    const newer = findTemplatesForVehicle(
      { make: "קיה קוריאה", model: "picanto", year: 2023, fuelType: "PETROL" },
      templates,
    );
    expect(newer).toHaveLength(1);
    expect(newer[0].id).toBe("t2");
  });

  it("matches Oshri's Hyundai i20 (2019 PETROL) when year is in range, and rejects outside range", () => {
    const inRange = findTemplatesForVehicle(
      { make: "יונדאי טורקיה", model: "I20", year: 2019, fuelType: "PETROL" },
      templates,
    );
    expect(inRange).toHaveLength(1);
    expect(inRange[0].id).toBe("t4");

    const outOfRange = findTemplatesForVehicle(
      { make: "יונדאי טורקיה", model: "I20", year: 2022, fuelType: "PETROL" },
      templates,
    );
    expect(outOfRange).toEqual([]);
  });

  it("returns no template for Oshri's SYM TL scooter when no file covers it", () => {
    const symTl = findTemplatesForVehicle(
      { make: "אס וי אמ טאיו", model: "TL", year: 2022, fuelType: "PETROL" },
      templates,
    );
    expect(symTl).toEqual([]);
  });

  it("does not falsely match look-alike models like I20 N LINE or I10 against I20", () => {
    expect(
      findTemplatesForVehicle(
        { make: "יונדאי טורקיה", model: "I20 N LINE", year: 2019, fuelType: "PETROL" },
        templates,
      ),
    ).toEqual([]);

    expect(
      findTemplatesForVehicle(
        { make: "יונדאי טורקיה", model: "I10", year: 2019, fuelType: "PETROL" },
        templates,
      ),
    ).toEqual([]);
  });

  it("matches registry models with dashes/spaces (e.g. ELANTRA-HEV)", () => {
    const elantra = findTemplatesForVehicle(
      { make: "יונדאי קוריאה", model: "elantra-hev", year: 2023, fuelType: "HYBRID" },
      templates,
    );
    expect(elantra).toHaveLength(1);
    expect(elantra[0].id).toBe("t5");
  });

  it("returns an empty array when fuelType, year, or model does not match", () => {
    expect(
      findTemplatesForVehicle(
        { make: "טויוטה יפן", model: "COROLLA", year: 2021, fuelType: "DIESEL" },
        templates,
      ),
    ).toEqual([]);

    expect(
      findTemplatesForVehicle(
        { make: "קיה סלובקיה", model: "PICANTO", year: 2015, fuelType: "PETROL" },
        templates,
      ),
    ).toEqual([]);

    expect(
      findTemplatesForVehicle(
        { make: "מאזדה יפן", model: "3", year: 2020, fuelType: "PETROL" },
        templates,
      ),
    ).toEqual([]);
  });

  describe("hybrid rule (the registry reports a non-plug-in hybrid as PETROL)", () => {
    it("a HYBRID template accepts a vehicle that arrives as PETROL", () => {
      const result = findTemplatesForVehicle(
        { make: "טויוטה יפן", model: "COROLLA HYBRID", year: 2021, fuelType: "PETROL" },
        templates,
      );
      expect(result.map((t) => t.fuelType)).toEqual(["HYBRID"]);
    });

    it("a HYBRID template still accepts HYBRID", () => {
      expect(
        findTemplatesForVehicle(
          { make: "טויוטה יפן", model: "COROLLA HYBRID", year: 2021, fuelType: "HYBRID" },
          templates,
        ),
      ).toHaveLength(1);
    });

    it("a PETROL template does not accept a HYBRID vehicle", () => {
      expect(
        findTemplatesForVehicle(
          { make: "קיה סלובקיה", model: "PICANTO", year: 2018, fuelType: "HYBRID" },
          templates,
        ),
      ).toEqual([]);
    });

    it("no other fuel type is treated as compatible", () => {
      expect(isFuelCompatible("HYBRID", "DIESEL")).toBe(false);
      expect(isFuelCompatible("HYBRID", "ELECTRIC")).toBe(false);
      expect(isFuelCompatible("PLUGIN_HYBRID", "PETROL")).toBe(false);
      expect(isFuelCompatible("PETROL", "PETROL")).toBe(true);
    });
  });

  describe("engine code rule", () => {
    const base = templates[0];
    const turbo: ServiceTemplate = {
      ...base,
      id: "s16",
      make: "Kia",
      model: "Sportage",
      registryModels: ["SPORTAGE"],
      registryEngineCodes: ["G4FP"],
      yearFrom: 2022,
      yearTo: 2026,
      name: "1.6 turbo",
    };
    const twoLitre: ServiceTemplate = {
      ...turbo,
      id: "s20",
      registryEngineCodes: ["G4NL"],
      engineCodeRequired: true,
      yearTo: 2024,
      name: "2.0",
    };
    const sportage = {
      make: "קיה סלובקיה",
      model: "SPORTAGE",
      year: 2023,
      fuelType: "PETROL" as const,
    };
    const names = (engineCode?: string | null) =>
      findTemplatesForVehicle({ ...sportage, engineCode }, [turbo, twoLitre]).map((t) => t.name);

    it("a vehicle with a listed code gets only the file for that engine", () => {
      expect(names("G4FP")).toEqual(["1.6 turbo"]);
      expect(names("G4NL")).toEqual(["2.0"]);
    });

    it("compares codes without regard to case or spaces", () => {
      expect(names(" g4nl ")).toEqual(["2.0"]);
    });

    it("a vehicle without a code gets the default file only", () => {
      expect(names(undefined)).toEqual(["1.6 turbo"]);
      expect(names(null)).toEqual(["1.6 turbo"]);
      expect(names("")).toEqual(["1.6 turbo"]);
    });

    it("a vehicle with a code that no file lists gets nothing", () => {
      expect(names("D4FE")).toEqual([]);
    });

    it("a file without codes accepts any engine code", () => {
      expect(
        findTemplatesForVehicle(
          {
            make: "קיה סלובקיה",
            model: "PICANTO",
            year: 2018,
            fuelType: "PETROL",
            engineCode: "G4LA",
          },
          templates,
        ).map((t) => t.id),
      ).toEqual(["t1"]);
    });

    it("isEngineCompatible covers the four cases", () => {
      expect(isEngineCompatible({}, "G4FP")).toBe(true);
      expect(isEngineCompatible({ registryEngineCodes: ["G4FP"] }, null)).toBe(true);
      expect(
        isEngineCompatible({ registryEngineCodes: ["G4FP"], engineCodeRequired: true }, null),
      ).toBe(false);
      expect(isEngineCompatible({ registryEngineCodes: ["G4FP"] }, "G4NL")).toBe(false);
    });
  });
  describe("model code rule (shared registry name and engine code)", () => {
    const base = {
      make: "Toyota",
      model: "Yaris",
      registryMakes: ["טויוטה"],
      vehicleType: "CAR" as const,
      serviceKey: "oil-change",
      name: "Oil change",
      intervalKm: 15000,
      intervalMonths: 12,
      firstAtKm: null,
      actions: [],
      parts: [],
      costMin: null,
      costMax: null,
      source: "test",
    };
    // Petrol car: owns the plain name. Hybrid car: owns "YARIS HYBRID" and takes the plain
    // name only with its own model code.
    const petrol: ServiceTemplate = {
      ...base,
      id: "petrol",
      registryModels: ["YARIS"],
      registryEngineCodes: ["M15A"],
      engineCodeRequired: true,
      registryModelCodes: ["MXPA11"],
      yearFrom: 2020,
      yearTo: 2024,
      fuelType: "PETROL",
    };
    const hybrid: ServiceTemplate = {
      ...base,
      id: "hybrid",
      registryModels: ["YARIS HYBRID"],
      registryStrictModels: ["YARIS"],
      registryEngineCodes: ["M15A"],
      registryModelCodes: ["MXPH11"],
      yearFrom: 2020,
      yearTo: 2026,
      fuelType: "HYBRID",
    };
    const ids = (model: string, modelCode?: string) =>
      findTemplatesForVehicle(
        {
          make: "טויוטה צרפת",
          model,
          year: 2024,
          fuelType: "PETROL",
          engineCode: "M15A",
          modelCode,
        },
        [petrol, hybrid],
      ).map((t) => t.id);

    it("M1: the plain name with the petrol model code gets the petrol file only", () => {
      expect(ids("YARIS", "MXPA11L-BHXNBW")).toEqual(["petrol"]);
    });

    it("M2: the plain name with the hybrid model code gets the hybrid file only", () => {
      expect(ids("YARIS", "MXPH11L-BHXNBW")).toEqual(["hybrid"]);
    });

    it("M3: the plain name without a model code never gets the strict file", () => {
      expect(ids("YARIS")).toEqual(["petrol"]);
    });

    it("M4: the file's own name still matches a vehicle without a model code", () => {
      expect(ids("YARIS HYBRID")).toEqual(["hybrid"]);
    });

    it("M5: the file's own name with a model code of another car gets nothing", () => {
      expect(ids("YARIS HYBRID", "NHP130L-CHXNBW")).toEqual([]);
    });

    it("M6: the model code is compared by prefix, ignoring case, spaces and dashes", () => {
      expect(ids("YARIS", " mxph-11l bhxnbw ")).toEqual(["hybrid"]);
    });

    it("M7: isModelCodeCompatible and hasListedModelCode cover their cases", () => {
      expect(isModelCodeCompatible({}, "MXPA11L")).toBe(true);
      expect(isModelCodeCompatible({ registryModelCodes: ["MXPA11"] }, null)).toBe(true);
      expect(isModelCodeCompatible({ registryModelCodes: ["MXPA11"] }, "MXPH11L")).toBe(false);
      expect(hasListedModelCode({ registryModelCodes: ["MXPA11"] }, null)).toBe(false);
      expect(hasListedModelCode({}, "MXPA11L")).toBe(false);
      expect(hasListedModelCode({ registryModelCodes: ["MXPA11"] }, "MXPA11L-X")).toBe(true);
    });
  });

  describe("strict-year rule (two generations in one model year)", () => {
    const base = {
      make: "Kia",
      model: "Picanto",
      registryMakes: ["קיה"],
      registryModels: ["PICANTO"],
      vehicleType: "CAR" as const,
      fuelType: "PETROL" as const,
      serviceKey: "oil-change",
      name: "Oil change",
      intervalKm: 15000,
      intervalMonths: 12,
      firstAtKm: null,
      actions: [],
      parts: [],
      costMin: null,
      costMax: null,
      source: "test",
    };
    // Old engine: sold through 2021, the smaller group that year, so 2021 is strict.
    const oldEngine: ServiceTemplate = {
      ...base,
      id: "old",
      registryEngineCodes: ["G4LA", "G3LA"],
      registryStrictYears: [2021],
      yearFrom: 2017,
      yearTo: 2021,
    };
    const newEngine: ServiceTemplate = {
      ...base,
      id: "new",
      registryEngineCodes: ["G4LF"],
      yearFrom: 2021,
      yearTo: 2026,
    };
    const ids = (year: number, engineCode?: string) =>
      findTemplatesForVehicle(
        { make: "קיה ד. קוריאה", model: "PICANTO", year, fuelType: "PETROL", engineCode },
        [oldEngine, newEngine],
      ).map((t) => t.id);

    it("Y1: in the strict year the old engine gets the old file", () => {
      expect(ids(2021, "G4LA")).toEqual(["old"]);
    });

    it("Y2: in the strict year the new engine gets the new file", () => {
      expect(ids(2021, "G4LF")).toEqual(["new"]);
    });

    it("Y3: in the strict year a vehicle without a code gets only the other file", () => {
      expect(ids(2021)).toEqual(["new"]);
    });

    it("Y4: outside the strict year a vehicle without a code still matches", () => {
      expect(ids(2019)).toEqual(["old"]);
    });

    it("Y5: a model code decides when the vehicle has one; otherwise the engine code", () => {
      const byModelCode = {
        registryStrictYears: [2019],
        registryModelCodes: ["AVA42"],
        registryEngineCodes: ["2AR"],
      };
      expect(passesStrictYear(byModelCode, { year: 2019, engineCode: "2AR" })).toBe(true);
      expect(passesStrictYear(byModelCode, { year: 2019 })).toBe(false);
      expect(
        passesStrictYear(byModelCode, { year: 2019, engineCode: "2AR", modelCode: "AXAH52L" }),
      ).toBe(false);
      expect(
        passesStrictYear(byModelCode, { year: 2019, engineCode: "XXX", modelCode: "AVA42L-A" }),
      ).toBe(true);
      expect(passesStrictYear(byModelCode, { year: 2018 })).toBe(true);
    });
  });
});
