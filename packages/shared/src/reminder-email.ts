// Reminder email content (Hebrew, right-to-left). Pure function: the API passes the result to
// the email provider. Everything that comes from data is HTML-escaped.
// PRIVACY: the email holds the plate (the owner's own), but no internal ids other than the
// vehicle link, and no tokens.

import type { ReminderPlan, ReminderServiceLine } from "./engine/reminders";

export interface ReminderEmailVehicle {
  make: string;
  model: string;
  year: number;
  plate: string;
}

export interface ReminderEmail {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** 7 digits: 12-345-67. 8 digits: 123-45-678. Anything else is returned as it is. */
export function formatPlate(plate: string): string {
  const digits = plate.replace(/\D/g, "");
  if (digits.length === 7) return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
  if (digits.length === 8) return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
  return plate;
}

/** 2026-12-25 -> 25.12.2026 */
export function formatDateHe(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split("-");
  return `${day}.${month}.${year}`;
}

function formatKm(km: number): string {
  return km.toLocaleString("en-US");
}

function serviceLineText(line: ReminderServiceLine): string {
  const when: string[] = [];
  if (line.dueAtKm !== null) when.push(`ב-${formatKm(line.dueAtKm)} ק"מ`);
  if (line.dueAtDate !== null) when.push(`עד ${formatDateHe(line.dueAtDate)}`);
  const cost =
    line.costMin !== null && line.costMax !== null
      ? ` · הערכת מחיר: ${formatKm(line.costMin)}–${formatKm(line.costMax)} ₪`
      : "";
  const status = line.overdue ? " (באיחור)" : "";
  return `${line.name}${status}${when.length > 0 ? " – " + when.join(" או ") : ""}${cost}`;
}

export function buildReminderEmail(
  plan: ReminderPlan,
  vehicle: ReminderEmailVehicle,
  vehicleUrl: string,
  /** Page where the owner turns reminders on and off. */
  settingsUrl: string,
): ReminderEmail {
  const vehicleName = `${vehicle.make} ${vehicle.model} ${vehicle.year}`;
  const plate = formatPlate(vehicle.plate);

  let subject: string;
  let intro: string;
  let lines: string[];
  let action: string;

  if (plan.type === "TEST") {
    subject =
      plan.daysLeft === 0
        ? `תזכורת: הטסט של ${vehicleName} (${plate}) פג היום`
        : `תזכורת: הטסט של ${vehicleName} (${plate}) פג בעוד ${plan.daysLeft} ימים`;
    intro = `תוקף רישיון הרכב (טסט) של ${vehicleName}, מספר רישוי ${plate}, מסתיים בתאריך ${formatDateHe(plan.dueDate)}.`;
    lines = ["התאריך נלקח ממאגר משרד התחבורה. אם כבר חידשת את הרישיון, אפשר להתעלם מההודעה."];
    action = "לעמוד הרכב";
  } else if (plan.type === "UPDATE_KM") {
    subject = `תזכורת: עדכון קילומטראז׳ ל-${vehicleName} (${plate})`;
    intro = `הקילומטראז׳ של ${vehicleName}, מספר רישוי ${plate}, לא עודכן כבר ${plan.daysSinceUpdate} ימים.`;
    lines = ["עדכון הקילומטראז׳ לוקח חצי דקה, ובלעדיו אי אפשר לדעת מתי הטיפול הבא מגיע."];
    action = "לעדכון הקילומטראז׳";
  } else {
    const anyOverdue = plan.services.some((s) => s.overdue);
    subject = anyOverdue
      ? `תזכורת: טיפול באיחור ל-${vehicleName} (${plate})`
      : `תזכורת: טיפול מתקרב ל-${vehicleName} (${plate})`;
    intro = `לפי לוח הטיפולים של ${vehicleName}, מספר רישוי ${plate}, הטיפולים הבאים מתקרבים או באיחור:`;
    lines = plan.services.map(serviceLineText);
    action = "לצפייה בטיפולים ולעדכון טיפול שבוצע";
  }

  const footer =
    plan.type === "SERVICE"
      ? "המחירים הם הערכה בלבד. ההודעה נשלחה מ-Car Maintenance Tracker כי הרכב רשום בחשבון שלך."
      : "ההודעה נשלחה מ-Car Maintenance Tracker כי הרכב רשום בחשבון שלך.";
  const settingsLabel = "לבחירת התזכורות שיישלחו אליך, או לכיבוי שלהן";

  const text = [
    intro,
    "",
    ...lines.map((l) => `• ${l}`),
    "",
    `${action}: ${vehicleUrl}`,
    "",
    footer,
    `${settingsLabel}: ${settingsUrl}`,
  ].join("\n");

  const html = [
    '<div dir="rtl" lang="he" style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#1f2937;max-width:560px;margin:0 auto;text-align:right">',
    `<p>${escapeHtml(intro)}</p>`,
    "<ul>",
    ...lines.map((l) => `<li>${escapeHtml(l)}</li>`),
    "</ul>",
    `<p><a href="${escapeHtml(vehicleUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px">${escapeHtml(action)}</a></p>`,
    `<p style="font-size:13px;color:#6b7280">${escapeHtml(footer)}<br><a href="${escapeHtml(settingsUrl)}" style="color:#6b7280">${escapeHtml(settingsLabel)}</a></p>`,
    "</div>",
  ].join("");

  return { subject, html, text };
}
