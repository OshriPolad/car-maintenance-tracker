/** "22012602" -> "220-12-602", "1234567" -> "12-345-67". Other lengths are shown as they are. */
export function formatPlate(plate: string): string {
  if (/^\d{7}$/.test(plate)) return `${plate.slice(0, 2)}-${plate.slice(2, 5)}-${plate.slice(5)}`;
  if (/^\d{8}$/.test(plate)) return `${plate.slice(0, 3)}-${plate.slice(3, 5)}-${plate.slice(5)}`;
  return plate;
}

export function formatKm(km: number): string {
  return `${km.toLocaleString("he-IL")} ק״מ`;
}

/** ISO timestamp -> "27.6.2027". Returns null when the value is not a valid date. */
export function formatDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  // The registry sends dates at midnight UTC, so format in UTC to keep the same calendar day.
  return date.toLocaleDateString("he-IL", { timeZone: "UTC" });
}

/** The registry sometimes has no production year (it is then saved as 0). */
export function formatYear(year: number): string {
  return year > 0 ? String(year) : "שנה לא ידועה";
}
