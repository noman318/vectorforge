import { defineConfig, devices } from "@playwright/test";

const PORT = 3000;
/** Session of the user created by `auth.setup.ts`, shared by signed-in tests. */
export const AUTH_STATE = "playwright/.auth/user.json";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "signed-out",
      testMatch: /signed-out\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium",
      testIgnore: /signed-out\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: AUTH_STATE },
    },
  ],
  webServer: [
    {
      command: "npm run dev",
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
    },
    {
      // Conversions run in the worker; extra workers are harmless.
      command: "npm run worker",
      wait: { stdout: /\[worker:conversions\] listening/ },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
