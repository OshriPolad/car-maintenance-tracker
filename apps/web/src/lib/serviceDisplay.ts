import type { DueStatus, ServicePart, ServiceRecordResponse } from "@cmt/shared";
import { formatDate } from "./format";
import type { ScheduledService } from "./services";

export const STATUS_LABELS: Record<DueStatus, string> = {
  overdue: "באיחור",
  "due-soon": "בקרוב",
  ok: "תקין",
};

const STATUS_ORDER: Record<DueStatus, number> = { overdue: 0, "due-soon": 1, ok: 2 };

/** Overdue first, then due soon, then ok. Inside a group, the nearest km first. Does not change the input. */
export function sortScheduled(services: ScheduledService[]): ScheduledService[] {
  return [...services].sort((a, b) => {
    const byStatus = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (byStatus !== 0) return byStatus;
    return (a.dueAtKm ?? Infinity) - (b.dueAtKm ?? Infinity);
  });
}

function km(value: number): string {
  return `${value.toLocaleString("he-IL")} ק״מ`;
}

/** "בעוד 8,000 ק״מ" / "באיחור של 2,000 ק״מ" / null when the service has no km interval. */
export function describeKmLeft(dueAtKm: number | null, currentKm: number): string | null {
  if (dueAtKm === null) return null;
  const left = dueAtKm - currentKm;
  if (left > 0) return `בעוד ${km(left)}`;
  if (left < 0) return `באיחור של ${km(-left)}`;
  return "הגיע הזמן";
}

/** "עד 1.3.2027", or null when there is no date (or it is not a valid date). */
export function describeDueDate(dueAtDate: string | null): string | null {
  if (!dueAtDate) return null;
  const date = formatDate(dueAtDate);
  return date ? `עד ${date}` : null;
}

/** "₪250–400", "₪300" or null when the API has no price. Always left-to-right so it never flips. */
export function formatPriceRange(min: number | null | undefined, max: number | null | undefined) {
  const low = min ?? max;
  const high = max ?? min;
  if (low === null || low === undefined || high === null || high === undefined) return null;
  const format = (value: number) => value.toLocaleString("he-IL");
  return low === high ? `₪${format(low)}` : `₪${format(low)}–${format(high)}`;
}

export interface PartPrice {
  /** "₪79–129", or null when we have no price for the part. */
  text: string | null;
  /**
   * True when the price is the shelf price of a unit or a pack and we could not work out the
   * price of the quantity the service needs (for example: a price "per plug or per set").
   */
  shelfPrice: boolean;
}

/** The price to show next to one part of a service. */
export function partPrice(part: ServicePart): PartPrice {
  const total = formatPriceRange(part.totalMin, part.totalMax);
  if (total) return { text: total, shelfPrice: false };
  const shelf = formatPriceRange(part.priceMin, part.priceMax);
  return { text: shelf, shelfPrice: shelf !== null };
}

export interface LabourLines {
  independent: string | null;
  authorized: string | null;
}

/**
 * The estimated price of the work alone: the garage total minus the parts total.
 * Null when the template has no parts total or no garage total to subtract from.
 */
export function labourLines(service: ScheduledService): LabourLines {
  const cost = service.item.cost;
  const labour = (totalMin?: number | null, totalMax?: number | null) => {
    const { partsMin, partsMax } = cost ?? {};
    if (totalMin == null || totalMax == null || partsMin == null || partsMax == null) return null;
    const low = totalMin - partsMin;
    const high = totalMax - partsMax;
    if (low <= 0 || high <= 0) return null;
    return formatPriceRange(Math.min(low, high), Math.max(low, high));
  };
  return {
    independent: labour(cost?.independentMin, cost?.independentMax),
    authorized: labour(cost?.authorizedMin, cost?.authorizedMax),
  };
}

export interface PriceLines {
  independent: string | null;
  authorized: string | null;
  /** Used only when the template has no split between garage types. */
  general: string | null;
}

export function priceLines(service: ScheduledService): PriceLines {
  const cost = service.item.cost;
  const independent = formatPriceRange(cost?.independentMin, cost?.independentMax);
  const authorized = formatPriceRange(cost?.authorizedMin, cost?.authorizedMax);
  const general =
    independent || authorized ? null : formatPriceRange(service.costMin, service.costMax);
  return { independent, authorized, general };
}

export interface Visit {
  /** "2026-03-01|70000": the date and km that group the records of one garage visit. */
  key: string;
  date: string;
  km: number;
  records: ServiceRecordResponse[];
  /** The visit's cost: the highest cost saved on its records (the form saves one cost per visit). */
  cost: number | null;
}

/** Groups records with the same date and km into one visit. Newest first. */
export function groupVisits(records: ServiceRecordResponse[]): Visit[] {
  const byKey = new Map<string, Visit>();
  for (const record of records) {
    const key = `${record.date}|${record.km}`;
    const visit = byKey.get(key) ?? {
      key,
      date: record.date,
      km: record.km,
      records: [],
      cost: null,
    };
    visit.records.push(record);
    if (record.cost !== null && (visit.cost === null || record.cost > visit.cost)) {
      visit.cost = record.cost;
    }
    byKey.set(key, visit);
  }
  return [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km);
}

export function totalCost(visits: Visit[]): number {
  return visits.reduce((sum, visit) => sum + (visit.cost ?? 0), 0);
}

/** "2026-03-01" -> "1.3.2026" (the date has no time, so no time zone shift). */
export function formatDay(day: string): string {
  return formatDate(`${day}T00:00:00.000Z`) ?? day;
}

/** "שמן מנוע (4 ליטר)", "מסנן שמן (1)", or just the name when the quantity is unknown. */
export function formatPart(part: ServicePart): string {
  if (part.quantity === null) return part.name;
  return `${part.name} (${part.quantity}${part.unit ? ` ${part.unit}` : ""})`;
}

/** Services that fall due at the same mileage: one trip to the garage. */
export interface GarageVisit {
  key: string;
  /** Null for a service that is due by date only; such a service is always alone in its visit. */
  dueAtKm: number | null;
  services: ScheduledService[];
  /** The most urgent status among the services. */
  status: DueStatus;
  /** Sum of our estimates for the services that have one. Null when none has. */
  independent: string | null;
  authorized: string | null;
  /** How many of the services have no estimate and are therefore missing from the totals. */
  unpricedCount: number;
}

/**
 * Groups scheduled services into garage visits by the km they are due at.
 * Keeps the order of the input (already sorted by urgency): a visit sits where its first service was.
 */
export function groupIntoVisits(services: ScheduledService[]): GarageVisit[] {
  const groups = new Map<string, ScheduledService[]>();
  for (const service of services) {
    const key = service.dueAtKm === null ? `single:${service.item.id}` : `km:${service.dueAtKm}`;
    groups.set(key, [...(groups.get(key) ?? []), service]);
  }

  return [...groups.entries()].map(([key, members]) => {
    const sum = (pick: (s: ScheduledService) => [number, number] | null) => {
      const ranges = members.map(pick).filter((range): range is [number, number] => range !== null);
      if (ranges.length === 0) return null;
      return formatPriceRange(
        ranges.reduce((total, [min]) => total + min, 0),
        ranges.reduce((total, [, max]) => total + max, 0),
      );
    };
    const range = (min?: number | null, max?: number | null): [number, number] | null => {
      const low = min ?? max;
      const high = max ?? min;
      return low == null || high == null ? null : [low, high];
    };
    const independentOf = (s: ScheduledService) =>
      range(s.item.cost?.independentMin, s.item.cost?.independentMax);
    const authorizedOf = (s: ScheduledService) =>
      range(s.item.cost?.authorizedMin, s.item.cost?.authorizedMax);
    const status = [...members].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status])[0]
      .status;

    return {
      key,
      dueAtKm: members[0].dueAtKm,
      services: members,
      status,
      independent: sum(independentOf),
      authorized: sum(authorizedOf),
      unpricedCount: members.filter((s) => !independentOf(s) && !authorizedOf(s)).length,
    };
  });
}
