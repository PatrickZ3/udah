import { defineConfig, devices } from "@playwright/test";

// Runs against a production build you start yourself (npm run build && npx next start -p 3123),
// signed in as the seeded demo user (npx tsx scripts/seed.ts). Dev data only.
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./e2e/.results",
  snapshotPathTemplate: "./e2e/.snapshots/{arg}{ext}",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3123",
    timezoneId: "America/Toronto",
    reducedMotion: "reduce",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
