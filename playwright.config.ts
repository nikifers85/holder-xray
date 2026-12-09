import { defineConfig } from "@playwright/test";

// End-to-end checks against production (read-only: no scans, no Deep X-ray runs).
// Run: npx playwright test   (E2E_BASE_URL overrides the target)
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  retries: 1,
  workers: 2,
  reporter: [["list"]],
  use: { baseURL: process.env.E2E_BASE_URL || "https://holder-xray.up.railway.app" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
