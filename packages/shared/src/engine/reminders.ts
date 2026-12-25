// Reminder planning: decides WHICH reminder a vehicle should get today, and under which
// deduplication key. Pure functions: no I/O, no framework code, so they are tested here and
// reused by the API's daily job.
// Owner: DevSecOps & Team Lead (Oshri).

import type { NextService } from "../types";

/** Days before the annual test expires at which a reminder goes out (first, then follow-up). */
export const TEST_REMINDER_WINDOWS_DAYS = [30, 7] as const;
export type TestReminderWindow = (typeof TEST_REMINDER_WINDOWS_DAYS)[number];

const DAY_MS = 86_400_000;

export interface ReminderServiceLine {
  name: string;
  dueAtKm: number | null;
  dueAtDate: string | null; // ISO date (YYYY-MM-DD)
  overdue: boolean;
  costMin: number | null;
  costMax: number | null;
}

export interface ServiceReminderPlan {
  type: "SERVICE";
  /** Same key = same milestone = no second email. Changes when a service is logged. */
  targetKey: string;
  /** Earliest due date / lowest due km among the listed services (for the Reminder row). */
  dueDate: string | null;
  dueKm: number | null;
  services: ReminderServiceLine[];
}

export interface TestReminderPlan {
  type: "TEST";
  targetKey: string;
  /** The day the annual test expires (YYYY-MM-DD). */
  dueDate: string;
  dueKm: null;
  window: TestReminderWindow;
  daysLeft: number;
}

export type ReminderPlan = ServiceReminderPlan | TestReminderPlan;

/**
 * One SERVICE reminder per vehicle, listing every service the engine marks "due-soon" or
 * "overdue" (within 1,000 km or 30 days by the engine's defaults). Returns null when nothing
 * is due.
 *
 * The key is built from each due service and its due point. Logging the service moves its due
 * point, so the key changes and the next milestone gets its own reminder. A second service
 * becoming due also changes the key: the owner then gets one more email listing both.
 */
export function planServiceReminder(scheduled: readonly NextService[]): ServiceReminderPlan | null {
  const due = scheduled.filter((s) => s.status === "due-soon" || s.status === "overdue");
  if (due.length === 0) return null;

  const sorted = [...due].sort((a, b) => a.item.id.localeCompare(b.item.id));
  const targetKey =
    "service:" +
    sorted.map((s) => `${s.item.id}@${s.dueAtKm ?? "-"}/${s.dueAtDate ?? "-"}`).join("|");

  const dates = due.map((s) => s.dueAtDate).filter((d): d is string => d !== null);
  const kms = due.map((s) => s.dueAtKm).filter((k): k is number => k !== null);

  return {
    type: "SERVICE",
    targetKey,
    dueDate: dates.length > 0 ? [...dates].sort()[0] : null,
    dueKm: kms.length > 0 ? Math.min(...kms) : null,
    // Overdue first, as the engine already orders them.
    services: due.map((s) => ({
      name: s.item.name,
      dueAtKm: s.dueAtKm,
      dueAtDate: s.dueAtDate,
      overdue: s.status === "overdue",
      costMin: s.costMin,
      costMax: s.costMax,
    })),
  };
}

/**
 * TEST reminder: 30 days before the annual test expires, and a follow-up 7 days before.
 * `testValidUntil` comes from the Ministry of Transport registry, so a renewed test moves the
 * date and the reminders stop by themselves. Returns null when the date is unknown, more than
 * 30 days away, or already passed.
 */
export function planTestReminder(
  testValidUntil: string | null,
  now: Date,
): TestReminderPlan | null {
  if (!testValidUntil) return null;
  const expiry = new Date(testValidUntil);
  if (Number.isNaN(expiry.getTime())) return null;

  const dueDate = expiry.toISOString().slice(0, 10);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysLeft = Math.round((Date.parse(dueDate) - today) / DAY_MS);
  if (daysLeft < 0 || daysLeft > 30) return null;

  const window: TestReminderWindow = daysLeft <= 7 ? 7 : 30;
  return {
    type: "TEST",
    targetKey: `test:${dueDate}:${window}d`,
    dueDate,
    dueKm: null,
    window,
    daysLeft,
  };
}
