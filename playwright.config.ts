import { defineConfig, devices } from "@playwright/test";

// E2E against the real built app (Cloudflare workerd via `astro preview`) and a
// local Supabase started by `npx supabase start` (migrations + supabase/seed.sql).
// Credentials for the app come from `.dev.vars` (workerd) — CI writes it from
// `supabase status`; locally copy `.env.test` to `.dev.vars`.
const PORT = Number(process.env.E2E_PORT ?? 4321);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Skip the managed server when pointing at an already running / deployed app.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run preview -- --port ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
