/**
 * Lists the names the Israeli vehicle registry (data.gov.il) uses for the makers in our
 * service template files, so the "registry" block of each file can be filled from real data.
 *
 * Run by hand only:  pnpm --filter @cmt/api exec tsx scripts/registry-names.ts [file-name-part]
 * It is not part of the build, the tests, CI or the deploy.
 *
 * How it works: for each maker (the Hebrew text in the file's registry.makes) it asks the
 * registry for the DISTINCT combinations of maker, model name, year and fuel, and prints one
 * line per model name with its year range. Distinct queries return every combination; a plain
 * full-text search for a model name (q=SPORTAGE) misses some models and only samples rows.
 *
 * Cars carry the commercial name in `kinuy_mishari`. The two-wheelers dataset has no such
 * field: the model is the type code in `degem_nm` (for example "LFB3", "SJ18").
 */
import * as fs from "node:fs";
import * as path from "node:path";

const DATA_GOV_ENDPOINT = "https://data.gov.il/api/3/action/datastore_search";
const CARS_RESOURCE_ID = "053cea08-09bc-40ec-8f7a-156f0677aff3";
const MOTORCYCLES_RESOURCE_ID = "bf9df4e2-d90d-4c0a-a400-19e15af8e95f";
const REQUEST_TIMEOUT_MS = 6000;
const PAUSE_MS = 500;
const PAGE_SIZE = 1000;
const MAX_PAGES = 8;

interface TemplateSummary {
  fileName: string;
  vehicleType: string;
  yearFrom: number;
  yearTo: number;
  registryMakes: string[];
}

type Row = Record<string, unknown>;

interface DataGovResponse {
  success?: boolean;
  result?: { records?: Row[] };
}

interface ModelSummary {
  model: string;
  makers: Set<string>;
  fuels: Set<string>;
  engineCc: Set<string>;
  minYear: number;
  maxYear: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadTemplates(dirPath: string): TemplateSummary[] {
  return fs
    .readdirSync(dirPath)
    .filter((f) => f.endsWith(".json") && !f.startsWith("_"))
    .sort()
    .map((fileName) => {
      const raw = JSON.parse(fs.readFileSync(path.join(dirPath, fileName), "utf8")) as {
        vehicleType?: string;
        yearFrom?: number;
        yearTo?: number;
        registry?: { makes?: string[] };
      };
      return {
        fileName,
        vehicleType: raw.vehicleType ?? "CAR",
        yearFrom: raw.yearFrom ?? 0,
        yearTo: raw.yearTo ?? 0,
        registryMakes: raw.registry?.makes ?? [],
      };
    });
}

async function fetchDistinctPage(
  resourceId: string,
  maker: string,
  fields: string[],
  offset: number,
): Promise<Row[]> {
  const url = new URL(DATA_GOV_ENDPOINT);
  url.searchParams.set("resource_id", resourceId);
  url.searchParams.set("q", maker);
  url.searchParams.set("fields", fields.join(","));
  url.searchParams.set("distinct", "true");
  url.searchParams.set("limit", String(PAGE_SIZE));
  url.searchParams.set("offset", String(offset));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = (await res.json()) as DataGovResponse;
    if (!json.success || !Array.isArray(json.result?.records)) {
      throw new Error("Invalid data.gov.il payload");
    }
    return json.result.records;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDistinct(resourceId: string, maker: string, fields: string[]): Promise<Row[]> {
  const rows: Row[] = [];
  for (let pageIndex = 0; pageIndex < MAX_PAGES; pageIndex++) {
    const page = await fetchDistinctPage(resourceId, maker, fields, pageIndex * PAGE_SIZE);
    rows.push(...page);
    if (page.length < PAGE_SIZE) {
      break;
    }
    await sleep(PAUSE_MS);
  }
  return rows;
}

function text(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function summarize(rows: Row[], modelField: string): ModelSummary[] {
  const byModel = new Map<string, ModelSummary>();
  for (const row of rows) {
    const model = text(row[modelField]);
    const year = Number(row.shnat_yitzur);
    if (!model || !Number.isInteger(year) || year < 1980 || year > 2035) {
      continue;
    }
    const entry = byModel.get(model) ?? {
      model,
      makers: new Set<string>(),
      fuels: new Set<string>(),
      engineCc: new Set<string>(),
      minYear: year,
      maxYear: year,
    };
    entry.makers.add(text(row.tozeret_nm));
    entry.fuels.add(text(row.sug_delek_nm));
    if (text(row.nefach_manoa)) {
      entry.engineCc.add(text(row.nefach_manoa));
    }
    entry.minYear = Math.min(entry.minYear, year);
    entry.maxYear = Math.max(entry.maxYear, year);
    byModel.set(model, entry);
  }
  return Array.from(byModel.values()).sort((a, b) => a.model.localeCompare(b.model));
}

async function main(): Promise<void> {
  const filter = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
  const templatesDir = path.resolve(__dirname, "../../../data/service-templates");
  const templates = loadTemplates(templatesDir).filter((t) =>
    filter ? t.fileName.toLowerCase().includes(filter.toLowerCase()) : true,
  );

  // One query per maker and dataset, even when several files share a maker.
  const done = new Set<string>();
  for (const template of templates) {
    const isTwoWheeler = template.vehicleType === "MOTORCYCLE";
    const resourceId = isTwoWheeler ? MOTORCYCLES_RESOURCE_ID : CARS_RESOURCE_ID;
    const modelField = isTwoWheeler ? "degem_nm" : "kinuy_mishari";
    const fields = isTwoWheeler
      ? ["tozeret_nm", "degem_nm", "shnat_yitzur", "sug_delek_nm", "nefach_manoa"]
      : ["tozeret_nm", "kinuy_mishari", "shnat_yitzur", "sug_delek_nm"];

    if (template.registryMakes.length === 0) {
      console.log(`\n=== ${template.fileName}: no registry.makes yet, add the Hebrew maker first`);
      continue;
    }

    for (const maker of template.registryMakes) {
      const key = `${resourceId}|${maker}`;
      if (done.has(key)) {
        continue;
      }
      done.add(key);

      console.log(`\n=== ${maker} (${isTwoWheeler ? "two-wheelers" : "cars"}, ${modelField}) ===`);
      try {
        const rows = await fetchDistinct(resourceId, maker, fields);
        for (const item of summarize(rows, modelField)) {
          const cc = item.engineCc.size > 0 ? ` | ${Array.from(item.engineCc).join("/")} cc` : "";
          console.log(
            `  ${item.model} | ${item.minYear}-${item.maxYear} | ${Array.from(item.fuels).join("/")}${cc} | ${Array.from(item.makers).join(", ")}`,
          );
        }
      } catch (error) {
        console.log(`  query error: ${(error as Error).message}`);
      }
      await sleep(PAUSE_MS);
    }
  }
}

void main();
