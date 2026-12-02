import { defineConfig, devices } from "@playwright/test";

const port = 3000;
const ci = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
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
  },
});
