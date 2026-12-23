import { existsSync } from "node:fs";

import { defineConfig, devices } from "@playwright/test";

import { TEST_CONTACT_EMAIL } from "./e2e/helpers/contact.ts";
import { TEST_ALLOWLIST } from "./e2e/helpers/teachers.ts";

// Locally, Clerk's keys are in .env.local, which Next.js reads for the server
// but Playwright doesn't read for the global setup. In CI they come from the
// job's environment. Variables already set are kept.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const port = 3000;
const ci = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: ci,
  // CI retries a failed test once and keeps its trace. A test that passes
  // only on retry is flaky, and is fixed before more features are merged.
  retries: ci ? 1 : 0,
  reporter: ci ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    locale: "ar",
    timezoneId: "Asia/Hebron",
    trace: "on-first-retry",
  },
  projects: [
    {
      // A small Android phone (360×640) in Chrome: what Darsi is built for.
      name: "android-chrome",
      use: { ...devices["Galaxy S5"] },
    },
  ],
  webServer: {
    // A production build, so caching (and later the service worker) is the
    // real one. CI builds in an earlier step; locally this builds first.
    command: ci ? "pnpm start" : "pnpm build && pnpm start",
    url: `http://localhost:${port}`,
    // Never reuse a running server: it could be `pnpm dev`, not a production
    // build. If the port is taken, the run fails and says so.
    reuseExistingServer: false,
    timeout: 180_000,
    // The test teachers replace whatever allowlist .env.local holds, and a
    // placeholder whatever contact address.
    env: {
      TEACHER_EMAILS: TEST_ALLOWLIST,
      CONTACT_EMAIL: TEST_CONTACT_EMAIL,
    },
  },
});
