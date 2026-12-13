import type { LoginRequest } from "@cmt/shared";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@cmt/shared";

// Simple on purpose: something@something.something with no spaces.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Same rules as CreateVehicleDto in apps/api/src/vehicles.
const PLATE_MIN_DIGITS = 5;
const PLATE_MAX_DIGITS = 9;
export const MAX_KM = 2_000_000;

export interface FieldErrors {
  email?: string;
  password?: string;
}

/** Returns an error message per invalid field. An empty object means the form is valid. */
export function validateCredentials({ email, password }: LoginRequest): FieldErrors {
  const errors: FieldErrors = {};

  if (!email.trim()) {
    errors.email = "יש להזין כתובת אימייל";
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    errors.email = "כתובת האימייל אינה תקינה";
  }

  if (!password) {
    errors.password = "יש להזין סיסמה";
  } else if (password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `הסיסמה חייבת להכיל לפחות ${PASSWORD_MIN_LENGTH} תווים`;
  } else if (password.length > PASSWORD_MAX_LENGTH) {
    errors.password = `הסיסמה יכולה להכיל עד ${PASSWORD_MAX_LENGTH} תווים`;
  }

  return errors;
}

/** "123-45-678" -> "12345678". The API does the same, so we can send what the user typed. */
export function normalizePlate(raw: string): string {
  return raw.replace(/\D/g, "");
}

/** Returns an error message, or undefined when the plate looks valid. */
export function validatePlate(raw: string): string | undefined {
  const digits = normalizePlate(raw);
  if (!digits) return "יש להזין מספר רישוי";
  if (digits.length < PLATE_MIN_DIGITS || digits.length > PLATE_MAX_DIGITS) {
    return `מספר רישוי תקין מכיל בין ${PLATE_MIN_DIGITS} ל-${PLATE_MAX_DIGITS} ספרות`;
  }
  return undefined;
}

/** "85,000" or "85 000" -> 85000. Returns null when the text is not a whole number. */
export function parseKm(raw: string): number | null {
  const cleaned = raw.replace(/[,\s]/g, "");
  return /^\d+$/.test(cleaned) ? Number(cleaned) : null;
}

/** Returns an error message, or undefined when the mileage is valid. */
export function validateKm(raw: string): string | undefined {
  if (!raw.trim()) return "יש להזין קילומטראז׳";
  const km = parseKm(raw);
  if (km === null) return "יש להזין מספר שלם, בלי אותיות או סימנים";
  if (km > MAX_KM) return `הקילומטראז׳ גבוה מדי (עד ${MAX_KM.toLocaleString("he-IL")})`;
  return undefined;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Today as "YYYY-MM-DD" in the user's own time zone (what a date input uses). */
export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** "2026-02-30" is not a real day, even though it looks like one. */
export function isRealIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * The km of the last service is optional. When it is filled it must be a whole number and
 * not higher than the current km. `currentKm` is null when the current km is not valid yet.
 */
export function validateLastServiceKm(raw: string, currentKm: number | null): string | undefined {
  if (!raw.trim()) return undefined;
  const km = parseKm(raw);
  if (km === null) return "יש להזין מספר שלם, בלי אותיות או סימנים";
  if (km > MAX_KM) return `הקילומטראז׳ גבוה מדי (עד ${MAX_KM.toLocaleString("he-IL")})`;
  if (currentKm !== null && km > currentKm) {
    return "הקילומטראז׳ בטיפול האחרון לא יכול להיות גבוה מהקילומטראז׳ הנוכחי";
  }
  return undefined;
}

/** The date of the last service is optional. When it is filled it must be a real day, not in the future. */
export function validateServiceDate(raw: string, today: string = todayIso()): string | undefined {
  if (!raw.trim()) return undefined;
  if (!isRealIsoDate(raw)) return "התאריך אינו תקין";
  if (raw > today) return "התאריך לא יכול להיות בעתיד";
  return undefined;
}

export const MAX_COST = 1_000_000;

/** The cost is optional, in whole shekels. */
export function validateCost(raw: string): string | undefined {
  if (!raw.trim()) return undefined;
  const cost = parseKm(raw);
  if (cost === null) return "יש להזין סכום במספרים שלמים";
  if (cost > MAX_COST) return "הסכום גבוה מדי";
  return undefined;
}

/** The date of a service that was done: required, a real day, not in the future. */
export function validateRequiredDate(raw: string, today: string = todayIso()): string | undefined {
  if (!raw.trim()) return "יש לבחור תאריך";
  return validateServiceDate(raw, today);
}
