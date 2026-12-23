import type { DueStatus, VehicleResponse } from "@cmt/shared";
import {
  describeDueDate,
  describeKmLeft,
  groupIntoVisits,
  sortScheduled,
  type GarageVisit,
} from "./serviceDisplay";
import type { NextServicesData } from "./services";

export interface DashboardEntry {
  vehicle: VehicleResponse;
  /** undefined while loading or after an error. */
  data: NextServicesData | undefined;
}

/** The first garage visit, or null when there is no data, no template or nothing scheduled. */
export function nextVisitOf(data: NextServicesData | undefined): GarageVisit | null {
  if (data?.match !== "matched" || data.scheduled.length === 0) return null;
  return groupIntoVisits(sortScheduled(data.scheduled))[0] ?? null;
}

/** "בעוד 8,000 ק״מ", "באיחור של 2,000 ק״מ", "עד 1.3.2027" or "לא הוגדר מועד". */
export function describeVisitWhen(visit: GarageVisit, currentKm: number): string {
  return (
    describeKmLeft(visit.dueAtKm, currentKm) ??
    describeDueDate(visit.services[0].dueAtDate) ??
    "לא הוגדר מועד"
  );
}

const STATUS_RANK: Record<DueStatus, number> = { overdue: 0, "due-soon": 1, ok: 2 };
const NO_VISIT_RANK = 3;

interface SortKey {
  entry: DashboardEntry;
  index: number;
  rank: number;
  kmLeft: number;
}

function sortKeyOf(entry: DashboardEntry, index: number): SortKey {
  const visit = nextVisitOf(entry.data);
  if (!visit) return { entry, index, rank: NO_VISIT_RANK, kmLeft: Infinity };
  const kmLeft = visit.dueAtKm === null ? Infinity : visit.dueAtKm - entry.vehicle.currentKm;
  return { entry, index, rank: STATUS_RANK[visit.status], kmLeft };
}

/**
 * Most urgent vehicle first: by the status of the next visit, then by the km left, then by the
 * original order. Does not change the input.
 */
export function sortDashboard(entries: DashboardEntry[]): DashboardEntry[] {
  return entries
    .map(sortKeyOf)
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      // Not a.kmLeft - b.kmLeft: Infinity - Infinity is NaN.
      if (a.kmLeft !== b.kmLeft) return a.kmLeft < b.kmLeft ? -1 : 1;
      return a.index - b.index;
    })
    .map((key) => key.entry);
}

/** Entries whose next visit is overdue or due-soon, in sortDashboard order. */
export function needsAttention(entries: DashboardEntry[]): DashboardEntry[] {
  return sortDashboard(entries).filter((entry) => {
    const status = nextVisitOf(entry.data)?.status;
    return status === "overdue" || status === "due-soon";
  });
}
