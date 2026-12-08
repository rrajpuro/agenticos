import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/svelte-*.journey.ts",
  // The LAN development stack compiles Classic and its BFF routes on first use.
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 45_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL,
    ignoreHTTPSErrors: process.env.E2E_INSECURE_TLS === "1",
    viewport: { width: 1440, height: 900 },
  },
});
