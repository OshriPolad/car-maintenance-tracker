import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against the production build served by `vite preview`.
// Build first: pnpm --filter @cmt/shared build && pnpm --filter @cmt/web build
const PORT = 4173;

export default defineConfig({
  testDir: "./e2e",
  // `.e2e.ts` keeps these files out of Vitest, which picks up `.test.ts` / `.spec.ts`.
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
