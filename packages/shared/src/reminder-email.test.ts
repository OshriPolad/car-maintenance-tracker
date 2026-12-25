import { describe, expect, it } from "vitest";
import { buildReminderEmail, escapeHtml, formatDateHe, formatPlate } from "./reminder-email";
import type {
  ServiceReminderPlan,
  TestReminderPlan,
  UpdateKmReminderPlan,
} from "./engine/reminders";

const vehicle = { make: "Hyundai", model: "i20", year: 2019, plate: "12345678" };
const url = "https://example.test/vehicles/abc";
const settingsUrl = "https://example.test/settings";

const servicePlan: ServiceReminderPlan = {
  type: "SERVICE",
  targetKey: "service:oil-change@30000/2026-05-01",
  dueDate: "2026-05-01",
  dueKm: 30000,
  services: [
    {
      name: "החלפת שמן ומסנן",
      dueAtKm: 30000,
      dueAtDate: "2026-05-01",
      overdue: true,
      costMin: 449,
      costMax: 650,
    },
    {
      name: "מסנן מזגן",
      dueAtKm: 30500,
      dueAtDate: null,
      overdue: false,
      costMin: null,
      costMax: null,
    },
  ],
};

const testPlan: TestReminderPlan = {
  type: "TEST",
  targetKey: "test:2027-01-24:30d",
  dueDate: "2027-01-24",
  dueKm: null,
  window: 30,
  daysLeft: 30,
};

describe("formatting helpers", () => {
  it("formats 7 and 8 digit plates and leaves others alone", () => {
    expect(formatPlate("1234567")).toBe("12-345-67");
    expect(formatPlate("12345678")).toBe("123-45-678");
    expect(formatPlate("12345")).toBe("12345");
  });

  it("formats dates day.month.year", () => {
    expect(formatDateHe("2026-12-25")).toBe("25.12.2026");
  });

  it("escapes HTML", () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;",
    );
  });
});

describe("buildReminderEmail", () => {
  it("writes a service reminder with every due service, its due point and its estimate", () => {
    const email = buildReminderEmail(servicePlan, vehicle, url, settingsUrl);
    expect(email.subject).toBe("תזכורת: טיפול באיחור ל-Hyundai i20 2019 (123-45-678)");
    expect(email.text).toContain(
      'החלפת שמן ומסנן (באיחור) – ב-30,000 ק"מ או עד 01.05.2026 · הערכת מחיר: 449–650 ₪',
    );
    expect(email.text).toContain('מסנן מזגן – ב-30,500 ק"מ');
    expect(email.text).toContain(url);
    expect(email.html).toContain('dir="rtl"');
    expect(email.html).toContain(`href="${url}"`);
  });

  it("says 'מתקרב' when nothing is overdue", () => {
    const plan = { ...servicePlan, services: [servicePlan.services[1]] };
    expect(buildReminderEmail(plan, vehicle, url, settingsUrl).subject).toBe(
      "תזכורת: טיפול מתקרב ל-Hyundai i20 2019 (123-45-678)",
    );
  });

  it("writes a test reminder with the days left and the expiry date", () => {
    const email = buildReminderEmail(testPlan, vehicle, url, settingsUrl);
    expect(email.subject).toBe("תזכורת: הטסט של Hyundai i20 2019 (123-45-678) פג בעוד 30 ימים");
    expect(email.text).toContain("24.01.2027");
    expect(email.text).toContain("משרד התחבורה");
  });

  it("says 'היום' on the last day", () => {
    const email = buildReminderEmail(
      { ...testPlan, daysLeft: 0, window: 7 },
      vehicle,
      url,
      settingsUrl,
    );
    expect(email.subject).toContain("פג היום");
  });

  it("escapes data that could carry HTML", () => {
    const plan: ServiceReminderPlan = {
      ...servicePlan,
      services: [{ ...servicePlan.services[1], name: "<script>alert(1)</script>" }],
    };
    const email = buildReminderEmail(plan, { ...vehicle, model: "<b>i20</b>" }, url, settingsUrl);
    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<b>i20</b>");
    expect(email.html).toContain("&lt;script&gt;");
  });

  it("writes an update-mileage reminder with the number of days", () => {
    const plan: UpdateKmReminderPlan = {
      type: "UPDATE_KM",
      targetKey: "update-km:2026-11-01:1",
      dueDate: null,
      dueKm: null,
      daysSinceUpdate: 54,
    };
    const email = buildReminderEmail(plan, vehicle, url, settingsUrl);
    expect(email.subject).toBe("תזכורת: עדכון קילומטראז׳ ל-Hyundai i20 2019 (123-45-678)");
    expect(email.text).toContain("לא עודכן כבר 54 ימים");
    expect(email.text).not.toContain("הערכה בלבד");
  });

  it("always links to the settings page, where reminders are turned off", () => {
    for (const plan of [servicePlan, testPlan]) {
      const email = buildReminderEmail(plan, vehicle, url, settingsUrl);
      expect(email.text).toContain(settingsUrl);
      expect(email.html).toContain(`href="${settingsUrl}"`);
    }
  });
});
