import { expect, test, type Page } from "@playwright/test";
import { installFakeApi, TEST_USER } from "./fake-api";

async function register(page: Page): Promise<void> {
  await page.goto("/register");
  await page.getByLabel("אימייל", { exact: true }).fill(TEST_USER.email);
  await page.getByLabel("סיסמה", { exact: true }).fill(TEST_USER.password);
  await page.getByRole("button", { name: "יצירת חשבון", exact: true }).click();
  await page.waitForURL(/\/vehicles$/);
}

async function addVehicle(page: Page): Promise<void> {
  await page.getByRole("link", { name: "הוספת הרכב הראשון", exact: true }).click();
  await expect(page).toHaveURL(/\/vehicles\/new$/);

  await page.getByLabel("מספר רישוי", { exact: true }).fill("12-345-67");
  await page.getByRole("button", { name: "חיפוש רכב", exact: true }).click();
  await expect(page.getByRole("heading", { name: "זה הרכב שלך?", exact: true })).toBeVisible();
  await expect(page.getByText("יונדאי טורקיה")).toBeVisible();

  await page.getByRole("button", { name: "כן, זה הרכב שלי", exact: true }).click();
  await expect(page.getByLabel("קילומטראז׳ נוכחי", { exact: true })).toBeVisible();

  await page.getByLabel("קילומטראז׳ נוכחי", { exact: true }).fill("67000");
  await page.getByLabel("אני לא יודע/ת", { exact: true }).check();
  await expect(page.getByText("נניח שהרכב טופל לפי הספר עד היום.")).toBeVisible();

  await page.getByRole("button", { name: "הוספת הרכב", exact: true }).click();
  await expect(page).toHaveURL(/\/vehicles$/);
  await expect(page.locator('a[href="/vehicles/veh-1"]').first()).toBeVisible();
}

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
}

test("E1: the full flow (desktop width)", async ({ page }) => {
  const api = await installFakeApi(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  // Step 1
  await register(page);
  await expect(page).toHaveURL(/\/vehicles$/);

  // Step 2
  await expect(page.getByRole("heading", { name: "הרכבים שלי", exact: true })).toBeVisible();
  await expect(page.getByText("עדיין אין רכבים")).toBeVisible();

  // Step 3
  await page.getByRole("link", { name: "הוספת הרכב הראשון", exact: true }).click();
  await expect(page).toHaveURL(/\/vehicles\/new$/);

  // Step 4
  await page.getByLabel("מספר רישוי", { exact: true }).fill("12-345-67");
  await page.getByRole("button", { name: "חיפוש רכב", exact: true }).click();
  await expect(page.getByRole("heading", { name: "זה הרכב שלך?", exact: true })).toBeVisible();
  await expect(page.getByText("יונדאי טורקיה")).toBeVisible();

  // Step 5
  await page.getByRole("button", { name: "כן, זה הרכב שלי", exact: true }).click();
  await expect(page.getByLabel("קילומטראז׳ נוכחי", { exact: true })).toBeVisible();

  // Step 6
  await page.getByLabel("קילומטראז׳ נוכחי", { exact: true }).fill("67000");
  await page.getByLabel("אני לא יודע/ת", { exact: true }).check();
  await expect(page.getByText("נניח שהרכב טופל לפי הספר עד היום.")).toBeVisible();

  // Step 7
  await page.getByRole("button", { name: "הוספת הרכב", exact: true }).click();
  await expect(page).toHaveURL(/\/vehicles$/);
  const vehicleLink = page.locator('a[href="/vehicles/veh-1"]').first();
  await expect(vehicleLink).toBeVisible();
  const postVehicleReq = api.requests.find((r) => r.method === "POST" && r.path === "/vehicles");
  expect(postVehicleReq?.body).toEqual({
    plate: "1234567",
    currentKm: 67000,
    lastServiceKm: null,
    lastServiceDate: null,
  });

  // Step 8
  await vehicleLink.click();
  await expect(page).toHaveURL(/\/vehicles\/veh-1$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "יונדאי טורקיה I20", exact: true }),
  ).toBeVisible();

  // Step 9
  await expect(page.getByRole("heading", { name: "הטיפולים הבאים", exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "החלפת שמן מנוע ומסנן שמן", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("₪369–654")).toBeVisible();
  await expect(page.getByText("עדיין לא תועדו טיפולים לרכב הזה.")).toBeVisible();

  // Step 10
  await page.getByRole("button", { name: "תיעוד טיפול שבוצע", exact: true }).click();
  await page.getByLabel("החלפת שמן מנוע ומסנן שמן", { exact: true }).check();
  await page.getByLabel("עלות (₪)", { exact: true }).fill("550");
  await page.getByRole("button", { name: "שמירת הטיפול", exact: true }).click();
  await expect(page.getByText("הטיפול נשמר")).toBeVisible();

  // Step 11
  await expect(page.getByText("סה״כ הוצאות על הרכב")).toContainText("₪550");
  const postRecordReq = api.requests.find(
    (r) => r.method === "POST" && r.path === "/vehicles/veh-1/service-records",
  );
  expect(postRecordReq?.body).toMatchObject({
    km: 67000,
    serviceKeys: ["oil-change"],
    cost: 550,
    date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
  });

  // Step 12
  await page.getByRole("button", { name: "עדכון קילומטראז׳", exact: true }).click();
  await page.getByLabel("קילומטראז׳ נוכחי", { exact: true }).fill("68000");
  await page.getByRole("button", { name: "שמירה", exact: true }).click();
  await expect(page.getByText("68,000 ק״מ")).toBeVisible();
  const patchVehicleReq = api.requests.find(
    (r) => r.method === "PATCH" && r.path === "/vehicles/veh-1",
  );
  expect(patchVehicleReq?.body).toMatchObject({ currentKm: 68000 });

  // Step 13
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "יונדאי טורקיה I20", exact: true }),
  ).toBeVisible();
  expect(api.requests.some((r) => r.method === "POST" && r.path === "/auth/refresh")).toBe(true);

  // Step 14
  await page.getByRole("button", { name: "התנתקות", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);

  // Step 15
  await page.getByLabel("אימייל", { exact: true }).fill(TEST_USER.email);
  await page.getByLabel("סיסמה", { exact: true }).fill(TEST_USER.password);
  await page.getByRole("button", { name: "התחברות", exact: true }).click();
  await expect(page).toHaveURL(/\/vehicles\/veh-1$/);

  // Step 16
  await page.getByRole("button", { name: "מחיקת הרכב", exact: true }).click();
  await page.getByRole("button", { name: "כן, למחוק את הרכב", exact: true }).click();
  await expect(page).toHaveURL(/\/vehicles$/);
  await expect(page.getByText("עדיין אין רכבים")).toBeVisible();

  // Step 17
  expect(pageErrors).toEqual([]);
  expect(api.unexpected).toEqual([]);
});

test("E2: wrong password", async ({ page }) => {
  const api = await installFakeApi(page);

  await page.goto("/login");
  await page.getByLabel("אימייל", { exact: true }).fill(TEST_USER.email);
  await page.getByLabel("סיסמה", { exact: true }).fill("wrong-password-1");
  await page.getByRole("button", { name: "התחברות", exact: true }).click();

  await expect(page.getByRole("alert")).toContainText("אימייל או סיסמה שגויים");
  await expect(page).toHaveURL(/\/login$/);
  expect(api.unexpected).toEqual([]);
});

test("E3: a logged-out user cannot open the vehicles page", async ({ page }) => {
  const api = await installFakeApi(page);

  await page.goto("/vehicles");

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator("form")).toBeVisible();
  expect(api.unexpected).toEqual([]);
});

test("E4: a plate that is not in the registry", async ({ page }) => {
  const api = await installFakeApi(page);

  await register(page);
  await page.getByRole("link", { name: "הוספת הרכב הראשון", exact: true }).click();
  await page.getByLabel("מספר רישוי", { exact: true }).fill("7654321");
  await page.getByRole("button", { name: "חיפוש רכב", exact: true }).click();

  await expect(page.getByRole("alert")).toContainText(
    "לא מצאנו רכב עם מספר הרישוי הזה. בדקו את המספר ונסו שוב",
  );
  await expect(page.getByRole("heading", { name: "זה הרכב שלך?", exact: true })).not.toBeVisible();
  expect(api.unexpected).toEqual([]);
});

test("E5: an email that is already registered", async ({ page }) => {
  const api = await installFakeApi(page);

  await register(page);
  await page.getByRole("button", { name: "התנתקות", exact: true }).click();
  await page.waitForURL(/\/login$/);

  await page.goto("/register");
  await page.getByLabel("אימייל", { exact: true }).fill(TEST_USER.email);
  await page.getByLabel("סיסמה", { exact: true }).fill(TEST_USER.password);
  await page.getByRole("button", { name: "יצירת חשבון", exact: true }).click();

  await expect(page.getByRole("alert")).toContainText("כתובת האימייל כבר רשומה");
  await expect(page).toHaveURL(/\/register$/);
  expect(api.unexpected).toEqual([]);
});

test.describe("E6: phone width, no horizontal scroll", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("E6: phone width, no horizontal scroll", async ({ page }) => {
    const api = await installFakeApi(page);

    for (const path of ["/", "/login", "/register"]) {
      await page.goto(path);
      await expect(page.locator("#root")).not.toBeEmpty();
      await expectNoHorizontalScroll(page);
    }

    await register(page);
    await expect(page.getByText("עדיין אין רכבים")).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.goto("/vehicles/new");
    await expect(page.getByLabel("מספר רישוי", { exact: true })).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.goto("/settings");
    await expect(page.getByRole("checkbox", { name: "עדכון קילומטראז׳" })).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.goto("/vehicles");
    await addVehicle(page);
    await expectNoHorizontalScroll(page);

    await page.locator('a[href="/vehicles/veh-1"]').first().click();
    await expect(page.getByRole("heading", { name: "הטיפולים הבאים", exact: true })).toBeVisible();
    await expectNoHorizontalScroll(page);

    expect(api.unexpected).toEqual([]);
  });
});

test.describe("E7: reminder switches", () => {
  test("E7: a user turns one reminder off and the choice is still there after a reload", async ({
    page,
  }) => {
    await installFakeApi(page);
    await register(page);

    await page.getByRole("link", { name: "תזכורות", exact: true }).click();
    await expect(page).toHaveURL(/\/settings$/);

    const service = page.getByRole("checkbox", { name: "טיפול מתקרב או באיחור" });
    const test_ = page.getByRole("checkbox", { name: "טסט שעומד לפוג" });
    const km = page.getByRole("checkbox", { name: "עדכון קילומטראז׳" });
    await expect(service).toBeChecked();
    await expect(test_).toBeChecked();
    await expect(km).toBeChecked();

    await km.click();
    await expect(km).not.toBeChecked();
    await expect(page.getByText("נשמר", { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("checkbox", { name: "עדכון קילומטראז׳" })).not.toBeChecked();
    await expect(page.getByRole("checkbox", { name: "טיפול מתקרב או באיחור" })).toBeChecked();
  });
});
