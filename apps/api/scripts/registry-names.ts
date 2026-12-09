import * as fs from "node:fs";
import * as path from "node:path";

const DATA_GOV_ENDPOINT = "https://data.gov.il/api/3/action/datastore_search";
const CARS_RESOURCE_ID = "053cea08-09bc-40ec-8f7a-156f0677aff3";
const MOTORCYCLES_RESOURCE_ID = "bf9df4e2-d90d-4c0a-a400-19e15af8e95f";
const REQUEST_TIMEOUT_MS = 6000;
const PAUSE_MS = 350;
const ROW_LIMIT = 500;

interface TemplateSummary {
  fileName: string;
  make: string;
  model: string;
  vehicleType: string;
  yearFrom: number;
  yearTo: number;
}

interface DataGovRow {
  tozeret_nm?: unknown;
  kinuy_mishari?: unknown;
  degem_nm?: unknown;
  shnat_yitzur?: unknown;
}

interface DataGovResponse {
  success?: boolean;
  result?: {
    records?: DataGovRow[];
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSearchTerms(model: string): string[] {
  // Remove parenthetical notes like "(CN7)" or "(XP560)" and trim powertrain suffixes
  const withoutParens = model
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const withoutSuffix = withoutParens
    .replace(/\b(hybrid|phev|electric|ev|plus|\+)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const firstToken = withoutSuffix.split(" ")[0] ?? "";

  const candidates = [withoutSuffix, firstToken].filter((s) => s.length >= 2);
  return Array.from(new Set(candidates.map((s) => s.toUpperCase())));
}

function loadTemplates(dirPath: string): TemplateSummary[] {
  const files = fs
    .readdirSync(dirPath)
    .filter((f) => f.endsWith(".json") && !f.startsWith("_"))
    .sort();

  return files.map((fileName) => {
    const raw = JSON.parse(fs.readFileSync(path.join(dirPath, fileName), "utf8")) as Record<
      string,
      unknown
    >;
    return {
      fileName,
      make: String(raw.make ?? ""),
      model: String(raw.model ?? ""),
      vehicleType: String(raw.vehicleType ?? "CAR"),
      yearFrom: Number(raw.yearFrom ?? 0),
      yearTo: Number(raw.yearTo ?? 0),
    };
  });
}

async function queryByQuery(resourceId: string, q: string): Promise<DataGovRow[]> {
  const url = new URL(DATA_GOV_ENDPOINT);
  url.searchParams.set("resource_id", resourceId);
  url.searchParams.set("q", q);
  url.searchParams.set("limit", String(ROW_LIMIT));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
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

function summarizeRows(rows: DataGovRow[]) {
  const map = new Map<
    string,
    {
      tozeret_nm: string;
      kinuy_mishari: string;
      degem_nm: string;
      count: number;
      minYear: number | null;
      maxYear: number | null;
    }
  >();

  for (const r of rows) {
    const maker = String(r.tozeret_nm ?? "").trim();
    const commercial = String(r.kinuy_mishari ?? "").trim();
    const code = String(r.degem_nm ?? "").trim();
    const yr = typeof r.shnat_yitzur === "number" ? r.shnat_yitzur : Number(r.shnat_yitzur);
    const validYear = Number.isInteger(yr) && yr >= 1980 && yr <= 2030 ? yr : null;

    const key = `${maker}|||${commercial}|||${code}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        tozeret_nm: maker,
        kinuy_mishari: commercial,
        degem_nm: code,
        count: 1,
        minYear: validYear,
        maxYear: validYear,
      });
    } else {
      existing.count += 1;
      if (validYear !== null) {
        existing.minYear =
          existing.minYear === null ? validYear : Math.min(existing.minYear, validYear);
        existing.maxYear =
          existing.maxYear === null ? validYear : Math.max(existing.maxYear, validYear);
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

async function main() {
  const args = process.argv.slice(2);
  const filterArg = args.find((a) => !a.startsWith("--"));
  const templatesDir = path.resolve(__dirname, "../../../data/service-templates");
  const templates = loadTemplates(templatesDir).filter((t) =>
    filterArg ? t.fileName.toLowerCase().includes(filterArg.toLowerCase()) : true,
  );

  for (const tpl of templates) {
    const datasetOrder =
      tpl.vehicleType === "MOTORCYCLE"
        ? [
            { label: "MOTORCYCLES", id: MOTORCYCLES_RESOURCE_ID },
            { label: "CARS", id: CARS_RESOURCE_ID },
          ]
        : [
            { label: "CARS", id: CARS_RESOURCE_ID },
            { label: "MOTORCYCLES", id: MOTORCYCLES_RESOURCE_ID },
          ];

    const searchTerms = buildSearchTerms(tpl.model);
    console.log(
      `\n=== ${tpl.fileName} (${tpl.make} ${tpl.model}, ${tpl.yearFrom}-${tpl.yearTo}, ${tpl.vehicleType}) | queries=${JSON.stringify(searchTerms)} ===`,
    );

    for (const ds of datasetOrder) {
      let rows: DataGovRow[] = [];
      let usedTerm = "";
      try {
        for (const term of searchTerms) {
          rows = await queryByQuery(ds.id, term);
          usedTerm = term;
          if (rows.length > 0) break;
          await sleep(PAUSE_MS);
        }
        const summary = summarizeRows(rows).slice(0, 15);
        console.log(
          `[${ds.label}] (q="${usedTerm}") rows=${rows.length}, top distinct combinations:`,
        );
        for (const item of summary) {
          const years =
            item.minYear !== null && item.maxYear !== null
              ? `${item.minYear}-${item.maxYear}`
              : "n/a";
          console.log(
            `  - count=${item.count} | years=${years} | tozeret_nm="${item.tozeret_nm}" | kinuy_mishari="${item.kinuy_mishari}" | degem_nm="${item.degem_nm}"`,
          );
        }
      } catch (err) {
        console.log(`[${ds.label}] query error: ${(err as Error).message}`);
      }
      await sleep(PAUSE_MS);
    }
  }
}

void main();
