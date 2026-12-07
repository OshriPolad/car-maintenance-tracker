import { expect, test } from "@playwright/test";

// Smoke tests: the built app starts and its public pages render.
// The full flow (register, log in, add a vehicle) is added once the real screens are merged.

test("home page renders in Hebrew, right to left, with no script errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");

  await expect(page).toHaveTitle("Car Maintenance Tracker");
  await expect(page.locator("html")).toHaveAttribute("lang", "he");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("#root")).not.toBeEmpty();
  expect(errors).toEqual([]);
});

for (const path of ["/login", "/register"]) {
  test(`${path} renders a form`, async ({ page }) => {
    await page.goto(path);

    await expect(page.locator("#root")).not.toBeEmpty();
    await expect(page.locator("form")).toBeVisible();
  });
}
