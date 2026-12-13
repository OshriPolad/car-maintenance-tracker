import { BadRequestException } from "@nestjs/common";

/** A calendar day with no time: "YYYY-MM-DD". */
export const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** Stores a date-only string as midnight UTC of that day. */
export function dateOnlyToDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** Returns the day of a stored date as "YYYY-MM-DD". */
export function dateToDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/**
 * Rejects a day that is in the future. The server clock is UTC and users are in other time
 * zones, where "today" can already be tomorrow in UTC, so one day of slack is allowed.
 */
export function assertNotInFuture(value: string, field: string, now: Date = new Date()): void {
  if (dateOnlyToDate(value).getTime() > now.getTime() + ONE_DAY_MS) {
    throw new BadRequestException(`${field} cannot be in the future`);
  }
}

export function assertLastServiceKmWithinMileage(
  lastServiceKm: number | null | undefined,
  currentKm: number,
): void {
  if (lastServiceKm != null && lastServiceKm > currentKm) {
    throw new BadRequestException("lastServiceKm cannot be higher than currentKm");
  }
}
