import { defineConfig, devices } from "@playwright/test";

/*
 * System e2e against the already-running local stack (pnpm stack up).
 * The suite never starts servers itself.
 */
export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:5173";
export const SESSION_FILE = ".auth/session.json";

const phone = {
  ...devices["Desktop Chrome"],
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
};
const desktop = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: "./specs",
  globalSetup: "./global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "auth", testMatch: /auth\.spec\.ts/, use: phone },
    {
      name: "mobile-390",
      testIgnore: /auth\.spec\.ts/,
      dependencies: ["auth"],
      use: { ...phone, storageState: SESSION_FILE },
    },
    {
      name: "desktop-1280",
      testIgnore: /auth\.spec\.ts/,
      dependencies: ["auth"],
      use: { ...desktop, storageState: SESSION_FILE },
    },
  ],
});
