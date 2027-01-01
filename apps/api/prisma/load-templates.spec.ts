import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { PrismaClient } from "@prisma/client";
import { RawTemplateFile } from "./validate-templates";
import { loadTemplates } from "./load-templates";

type DataRow = {
  make: string;
  model: string;
  yearFrom: number;
  yearTo: number;
  fuelType: string;
  serviceKey: string;
  registryMakes: string[];
  registryModels: string[];
  registryEngineCodes: string[];
  engineCodeRequired: boolean;
  registryModelCodes: string[];
  registryStrictModels: string[];
  registryStrictYears: number[];
  vehicleType: string;
  name: string;
  intervalKm: number | null;
  intervalMonths: number | null;
  firstAtKm: number | null;
  actions: string[];
  parts: unknown[];
  costMin: number | null;
  costMax: number | null;
  cost: unknown;
  sourcesCount: number;
  verified: boolean;
  notes: string | null;
  source: string;
};

type ExistingRow = DataRow & {
  id: string;
  createdAt: Date;
  updatedAt: Date;
};

const baseFile = (): RawTemplateFile => ({
  make: "TestMake",
  model: "TestModel",
  registry: { makes: ["TESTMAKE"], models: ["TESTMODEL"] },
  vehicleType: "CAR",
  yearFrom: 2015,
  yearTo: 2018,
  engine: { fuelType: "PETROL" },
  collectedBy: "test",
  verified: false,
  status: "DRAFT",
  sources: [{ id: "s1", title: "Test source" }],
  services: [
    {
      id: "oil-change",
      name: "Oil",
      intervalKm: 15000,
      intervalMonths: 12,
      actions: ["a"],
      parts: [{ name: "Oil", quantity: 4, unit: "L" }],
      sourcesCount: 1,
      sourceIds: ["s1"],
      cost: { independentMin: 300, independentMax: 400 },
    },
    {
      id: "air-filter",
      name: "Air",
      intervalKm: 30000,
      intervalMonths: null,
      actions: ["b"],
      parts: [],
      sourcesCount: 1,
      sourceIds: ["s1"],
    },
  ],
});

describe("load-templates", () => {
  let dirPath: string;
  let findMany: jest.Mock;
  let createMany: jest.Mock;
  let update: jest.Mock;
  let deleteMany: jest.Mock;
  let transaction: jest.Mock;
  let prisma: PrismaClient;

  const writeFile = (
    fileName: string,
    overrides: (file: RawTemplateFile) => RawTemplateFile = (file) => file,
  ) => {
    const file = overrides(baseFile());
    fs.writeFileSync(path.join(dirPath, fileName), JSON.stringify(file));
  };

  const desiredRows = (file = baseFile()): DataRow[] =>
    file.services.map((service) => ({
      make: file.make,
      model: file.model,
      yearFrom: file.yearFrom,
      yearTo: file.yearTo,
      fuelType: file.engine.fuelType,
      serviceKey: service.id,
      registryMakes: file.registry.makes.map((value) => value.trim()),
      registryModels: file.registry.models.map((value) => value.trim()),
      registryEngineCodes: [],
      engineCodeRequired: false,
      registryModelCodes: [],
      registryStrictModels: [],
      registryStrictYears: [],
      vehicleType: file.vehicleType,
      name: service.name,
      intervalKm: service.intervalKm ?? null,
      intervalMonths: service.intervalMonths ?? null,
      firstAtKm: service.firstAtKm ?? null,
      actions: service.actions,
      parts: service.parts,
      costMin: service.costMin ?? null,
      costMax: service.costMax ?? null,
      cost: service.cost ?? null,
      sourcesCount: service.sourcesCount,
      verified: file.verified,
      notes: service.noteHe ?? null,
      source: file.sources[0]?.title ?? file.status,
    }));

  const asExisting = (row: DataRow, id: string): ExistingRow => ({
    ...row,
    id,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  });

  const makePrisma = (existing: ExistingRow[] = []) => {
    findMany = jest.fn().mockResolvedValue(existing);
    createMany = jest.fn().mockReturnValue({ operation: "createMany" });
    update = jest.fn().mockReturnValue({ operation: "update" });
    deleteMany = jest.fn().mockReturnValue({ operation: "deleteMany" });
    transaction = jest.fn().mockResolvedValue([]);
    prisma = {
      serviceTemplate: { findMany, createMany, update, deleteMany },
      $transaction: transaction,
    } as unknown as PrismaClient;
  };

  const rowsFromBase = () => desiredRows().map((row, index) => asExisting(row, `base-${index}`));

  beforeEach(() => {
    dirPath = fs.mkdtempSync(path.join(os.tmpdir(), "templates-"));
    makePrisma();
  });

  afterEach(() => {
    fs.rmSync(dirPath, { recursive: true, force: true });
  });

  it("T1: creates all rows in a single transaction", async () => {
    writeFile("base.json");

    await expect(loadTemplates(prisma, dirPath)).resolves.toEqual({
      filesCount: 1,
      servicesCount: 2,
      created: 2,
      updated: 0,
      deleted: 0,
      unchanged: 0,
    });
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(transaction.mock.calls[0][0]).toHaveLength(1);
    expect(createMany).toHaveBeenCalledTimes(1);
    expect(createMany.mock.calls[0][0].data).toHaveLength(2);
    expect(update).not.toHaveBeenCalled();
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("T2: does not write when all rows are unchanged", async () => {
    writeFile("base.json");
    makePrisma(rowsFromBase());

    await expect(loadTemplates(prisma, dirPath)).resolves.toMatchObject({
      created: 0,
      updated: 0,
      deleted: 0,
      unchanged: 2,
    });
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(transaction).not.toHaveBeenCalled();
    expect(createMany).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("T3: updates a row when a scalar data field changes", async () => {
    writeFile("base.json");
    const existing = rowsFromBase();
    existing[0].intervalKm = 10000;
    makePrisma(existing);

    await expect(loadTemplates(prisma, dirPath)).resolves.toMatchObject({
      updated: 1,
      unchanged: 1,
    });
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { id: existing[0].id },
      data: expect.objectContaining({ intervalKm: 15000 }),
    });
    expect(createMany).not.toHaveBeenCalled();
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("T4: ignores object key order when comparing JSON data", async () => {
    writeFile("base.json");
    const existing = rowsFromBase();
    existing[0].parts = [{ unit: "L", quantity: 4, name: "Oil" }];
    existing[0].cost = { independentMax: 400, independentMin: 300 };
    makePrisma(existing);

    await expect(loadTemplates(prisma, dirPath)).resolves.toMatchObject({ unchanged: 2 });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("T5: updates a row when an array value changes", async () => {
    writeFile("base.json");
    const existing = rowsFromBase();
    existing[0].actions = ["a", "x"];
    makePrisma(existing);

    await expect(loadTemplates(prisma, dirPath)).resolves.toMatchObject({ updated: 1 });
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("T6: deletes stale rows before other transaction operations", async () => {
    writeFile("base.json");
    const existing = [
      ...rowsFromBase(),
      { ...rowsFromBase()[0], id: "stale", serviceKey: "old-service" },
    ];
    makePrisma(existing);

    await expect(loadTemplates(prisma, dirPath)).resolves.toMatchObject({
      deleted: 1,
      unchanged: 2,
    });
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["stale"] } } });
    expect(transaction.mock.calls[0][0][0]).toBe(deleteMany.mock.results[0].value);
  });

  it("T7: refuses a stale deletion of more than half the table", async () => {
    writeFile("base.json");
    const base = rowsFromBase();
    const gone = Array.from({ length: 4 }, (_, index) => ({
      ...base[0],
      id: `gone-${index}`,
      make: "Gone",
    }));
    makePrisma([...base, ...gone]);

    await expect(loadTemplates(prisma, dirPath)).rejects.toThrow(
      "Refusing to delete 4 of 6 service templates",
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it("T8: refuses a mostly stale table even when one desired row remains", async () => {
    writeFile("base.json");
    const base = rowsFromBase();
    const gone = Array.from({ length: 5 }, (_, index) => ({
      ...base[0],
      id: `gone-${index}`,
      make: "Gone",
    }));
    makePrisma([base[0], ...gone]);

    await expect(loadTemplates(prisma, dirPath)).rejects.toThrow(
      "Refusing to delete 5 of 6 service templates",
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it("T9: rejects an empty template directory before reading the database", async () => {
    await expect(loadTemplates(prisma, dirPath)).rejects.toThrow(
      `No template JSON files found in ${dirPath}`,
    );
    expect(findMany).not.toHaveBeenCalled();
  });

  it("T10: rejects invalid template data before reading the database", async () => {
    writeFile("invalid.json", (file) => ({ ...file, make: "" }));

    await expect(loadTemplates(prisma, dirPath)).rejects.toThrow("Template validation failed:");
    expect(findMany).not.toHaveBeenCalled();
  });

  it("T11: rejects duplicate desired keys before reading the database", async () => {
    writeFile("first.json");
    writeFile("second.json");

    await expect(loadTemplates(prisma, dirPath)).rejects.toThrow(
      "Duplicate service template key: TestMake|TestModel|2015|2018|PETROL|oil-change",
    );
    expect(findMany).not.toHaveBeenCalled();
  });

  it("T12: stores the Hebrew user note instead of the research note", async () => {
    writeFile("base.json", (file) => ({
      ...file,
      services: file.services.map((service) =>
        service.id === "air-filter"
          ? { ...service, noteHe: "הערה", notes: "english research note" }
          : service,
      ),
    }));

    await loadTemplates(prisma, dirPath);

    const airFilter = createMany.mock.calls[0][0].data.find(
      (row: DataRow) => row.serviceKey === "air-filter",
    );
    expect(airFilter.notes).toBe("הערה");
  });

  it("T13: treats a missing cost and database null as equal", async () => {
    writeFile("base.json");
    const existing = rowsFromBase();
    existing[1].cost = null;
    makePrisma(existing);

    await expect(loadTemplates(prisma, dirPath)).resolves.toMatchObject({ unchanged: 2 });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("T14: allows deleting exactly half the existing rows", async () => {
    writeFile("base.json");
    const base = rowsFromBase();
    const gone = Array.from({ length: 2 }, (_, index) => ({
      ...base[0],
      id: `gone-${index}`,
      make: "Gone",
    }));
    makePrisma([...base, ...gone]);

    await expect(loadTemplates(prisma, dirPath)).resolves.toMatchObject({
      deleted: 2,
      unchanged: 2,
    });
    expect(deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["gone-0", "gone-1"] } },
    });
  });
});
