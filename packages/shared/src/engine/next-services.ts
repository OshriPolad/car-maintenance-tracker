// Service engine: given a vehicle, its service template and its history,
// calculate when each service is due. Pure function: no I/O, no framework code.
// Owner: Database & Service Engine (Ilay).

import type {
  AskGarageService,
  NextService,
  NextServicesResult,
  ServiceRecord,
  ServiceTemplate,
  ServiceTemplateItem,
  Vehicle,
} from "../types";

export interface EngineOptions {
  /** Reference date ("today"). Injected so the function stays testable. */
  now: Date;
  /** How close (in km) counts as "due soon". */
  dueSoonKm?: number;
  /** How close (in days) counts as "due soon". */
  dueSoonDays?: number;
}

export type EngineTemplateInput = ServiceTemplateItem | ServiceTemplate;

export type EngineVehicleInput = Pick<Vehicle, "currentKm"> &
  Partial<Pick<Vehicle, "lastServiceKm" | "lastServiceDate">>;

const UNKNOWN_LAST_DATE_NOTE = "תאריך הטיפול האחרון לא ידוע — מומלץ לבדוק מול המוסך";

function toTemplateItem(entry: EngineTemplateInput): ServiceTemplateItem {
  if ("serviceKey" in entry) {
    return {
      id: entry.serviceKey,
      name: entry.name,
      intervalKm: entry.intervalKm,
      intervalMonths: entry.intervalMonths,
      firstAtKm: entry.firstAtKm,
      actions: entry.actions,
      parts: entry.parts,
      costMin: entry.costMin,
      costMax: entry.costMax,
      cost: entry.cost,
      sourcesCount: entry.sourcesCount,
      verified: entry.verified,
      notes: entry.notes,
    };
  }
  return entry;
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
}

function findLatestRecord(
  history: readonly ServiceRecord[],
  serviceKey: string,
): ServiceRecord | undefined {
  const matching = history.filter((r) => r.serviceKey === serviceKey);
  if (matching.length === 0) return undefined;

  return [...matching].sort((a, b) => {
    const timeDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.km - a.km;
  })[0];
}

/**
 * Computes the next scheduled due km for a service with NO history record,
 * assuming all schedule points <= baselineKm were completed on time.
 */
function computeAssumedDueAtKm(
  baselineKm: number,
  intervalKm: number,
  firstAtKm?: number | null,
): number {
  const firstPoint = firstAtKm ?? intervalKm;
  if (baselineKm < firstPoint) {
    return firstPoint;
  }
  const stepsAfterFirst = Math.floor((baselineKm - firstPoint) / intervalKm);
  return firstPoint + (stepsAfterFirst + 1) * intervalKm;
}

export function getNextServices(
  vehicle: EngineVehicleInput,
  template: readonly EngineTemplateInput[],
  history: readonly ServiceRecord[],
  { now, dueSoonKm = 1000, dueSoonDays = 30 }: EngineOptions,
): NextServicesResult {
  const scheduled: NextService[] = [];
  const askGarage: AskGarageService[] = [];

  for (const rawEntry of template) {
    const item = toTemplateItem(rawEntry);
    const costMin = item.costMin ?? null;
    const costMax = item.costMax ?? null;
    const verified = item.verified ?? false;

    // Services with neither km nor time interval cannot have a computed due date.
    if (item.intervalKm === null && item.intervalMonths === null) {
      askGarage.push({
        item,
        askGarage: true,
        notes: item.notes ?? null,
        costMin,
        costMax,
        verified,
      });
      continue;
    }

    const last = findLatestRecord(history, item.id);

    // Time-only service with no record and no known lastServiceDate -> askGarage
    if (item.intervalKm === null && !last && !vehicle.lastServiceDate) {
      const combinedNotes = item.notes
        ? `${item.notes} (${UNKNOWN_LAST_DATE_NOTE})`
        : UNKNOWN_LAST_DATE_NOTE;
      askGarage.push({
        item,
        askGarage: true,
        notes: combinedNotes,
        costMin,
        costMax,
        verified,
      });
      continue;
    }

    let dueAtKm: number | null = null;
    if (item.intervalKm !== null) {
      if (last) {
        dueAtKm = last.km + item.intervalKm;
      } else {
        const baselineKm = vehicle.lastServiceKm ?? vehicle.currentKm;
        dueAtKm = computeAssumedDueAtKm(baselineKm, item.intervalKm, item.firstAtKm);
      }
    }

    let dueAtDate: Date | null = null;
    if (item.intervalMonths !== null) {
      if (last) {
        dueAtDate = addMonths(new Date(last.date), item.intervalMonths);
      } else if (vehicle.lastServiceDate) {
        dueAtDate = addMonths(new Date(vehicle.lastServiceDate), item.intervalMonths);
      }
    }

    const kmLeft = dueAtKm === null ? Infinity : dueAtKm - vehicle.currentKm;
    const daysLeft =
      dueAtDate === null ? Infinity : (dueAtDate.getTime() - now.getTime()) / 86_400_000;

    const status: NextService["status"] =
      kmLeft <= 0 || daysLeft <= 0
        ? "overdue"
        : kmLeft <= dueSoonKm || daysLeft <= dueSoonDays
          ? "due-soon"
          : "ok";

    scheduled.push({
      item,
      dueAtKm,
      dueAtDate: dueAtDate ? dueAtDate.toISOString().slice(0, 10) : null,
      status,
      costMin,
      costMax,
      verified,
      assumed: !last,
    });
  }

  const rank = { overdue: 0, "due-soon": 1, ok: 2 } as const;
  scheduled.sort((a, b) => rank[a.status] - rank[b.status]);

  return { scheduled, askGarage };
}
