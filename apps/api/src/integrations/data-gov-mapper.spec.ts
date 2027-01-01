import carFixture from "./__fixtures__/car-response.json";
import motorcycleFixture from "./__fixtures__/motorcycle-response.json";
import {
  mapDataGovRecord,
  mapFuelType,
  normalizePlate,
  parseTestValidUntil,
} from "./data-gov-mapper";

describe("data-gov-mapper", () => {
  it("normalizes plate numbers by removing dashes, spaces, and non-digits", () => {
    expect(normalizePlate("220-12-602")).toBe("22012602");
    expect(normalizePlate(" 572 081 04 ")).toBe("57208104");
  });

  it("maps a real private car record including testValidUntil", () => {
    const record = carFixture.result.records[0];
    const mapped = mapDataGovRecord(record, "CAR", "22012602");

    expect(mapped).toEqual({
      plate: "22012602",
      make: "טויוטה צרפת",
      model: "YARIS",
      year: 2020,
      vehicleType: "CAR",
      fuelType: "PETROL",
      testValidUntil: "2027-06-27T00:00:00.000Z",
      engineCode: "2NR",
      modelCode: "NSP131L-CHXNBW",
    });
  });

  it("maps a real motorcycle record with testValidUntil as null when absent", () => {
    const record = motorcycleFixture.result.records[0];
    const mapped = mapDataGovRecord(record, "MOTORCYCLE", "57208104");

    expect(mapped).toEqual({
      plate: "57208104",
      make: "אס ווי אמ טאיו",
      model: "TL",
      year: 2026,
      vehicleType: "MOTORCYCLE",
      fuelType: "PETROL",
      testValidUntil: null,
      modelCode: "TL",
    });
  });

  it("keeps the registry engine code, trimmed and upper-cased, and leaves it out when absent", () => {
    const record = carFixture.result.records[0];
    expect(
      mapDataGovRecord({ ...record, degem_manoa: " g4fp " }, "CAR", "22012602").engineCode,
    ).toBe("G4FP");
    expect(mapDataGovRecord({ ...record, degem_manoa: "" }, "CAR", "22012602")).not.toHaveProperty(
      "engineCode",
    );
  });

  it("keeps the registry model code, trimmed and upper-cased, and leaves it out when absent", () => {
    const record = carFixture.result.records[0];
    expect(
      mapDataGovRecord({ ...record, degem_nm: " zwe211l-dexnbw " }, "CAR", "22012602").modelCode,
    ).toBe("ZWE211L-DEXNBW");
    expect(mapDataGovRecord({ ...record, degem_nm: "" }, "CAR", "22012602")).not.toHaveProperty(
      "modelCode",
    );
  });

  it("returns null for missing or invalid tokef_dt values", () => {
    expect(parseTestValidUntil(undefined)).toBeNull();
    expect(parseTestValidUntil(null)).toBeNull();
    expect(parseTestValidUntil("")).toBeNull();
    expect(parseTestValidUntil("not-a-date")).toBeNull();
  });

  it("maps known Hebrew/English fuel types accurately", () => {
    expect(mapFuelType("בנזין")).toBe("PETROL");
    expect(mapFuelType("דיזל")).toBe("DIESEL");
    expect(mapFuelType("חשמל")).toBe("ELECTRIC");
    expect(mapFuelType("היברידי")).toBe("HYBRID");
    expect(mapFuelType("פלאג-אין")).toBe("PLUGIN_HYBRID");
  });
});
