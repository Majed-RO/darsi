import { expect, test } from "@playwright/test";

import { holdsClerkCode, mayBeCached } from "@/client/cache-rules";
import { ar } from "@/messages/ar";

import {
  cachedPaths,
  cachedScripts,
  seedWaitingAnswers,
  syncLine,
  waitForHomeWorker,
  waitForOfflineCopy,
} from "./helpers/offline";

// Offline is simulated with Playwright's offline mode for the whole browser
// context, as on a phone in airplane mode.

test("after one visit, the practice app opens offline from the phone's copy", async ({
  page,
  context,
}) => {
  await page.goto("/practice");
  await waitForOfflineCopy(page);

  await context.setOffline(true);
  const failed: string[] = [];
  page.on("requestfailed", (request) => failed.push(request.url()));

  const response = await page.reload();

  expect(response?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.practice.title,
  );
  // The page's JavaScript runs: the sync line says the phone is offline.
  await expect(syncLine(page)).toContainText(ar.sync.offline);
  // Everything the page needs (JavaScript, CSS, fonts, icons) is on the phone.
  expect(failed).toEqual([]);

  await context.setOffline(false);
  await expect(syncLine(page)).not.toContainText(ar.sync.offline);
});

test("offline, Darsi's plain address opens the practice app, and only that address does", async ({
  page,
  context,
}) => {
  await page.goto("/practice");
  await waitForHomeWorker(page);

  // Online, it's the home page, from the server.
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: ar.home.studentEntrance }),
  ).toBeVisible();

  await context.setOffline(true);
  await page.goto("/");
  await expect(page).toHaveURL(/\/practice$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.practice.title,
  );
  await expect(syncLine(page)).toContainText(ar.sync.offline);

  // The worker covers these addresses too, and leaves them to the network.
  for (const path of ["/sign-in", "/teacher", "/teacher/sign-in"]) {
    await expect(page.goto(path)).rejects.toThrow("ERR_INTERNET_DISCONNECTED");
  }

  await context.setOffline(false);
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("link", { name: ar.home.studentEntrance }),
  ).toBeVisible();
});

test("the waiting answers' count is shown, and survives reopening offline", async ({
  page,
  context,
}) => {
  await page.goto("/practice");
  await waitForOfflineCopy(page);
  await seedWaitingAnswers(page, "student-synthetic-1", 3);
  await page.reload();

  const status = syncLine(page);
  await expect(status).toContainText("٣");
  await expect(status).toContainText(ar.sync.waiting.few);

  await context.setOffline(true);
  await page.reload();

  await expect(status).toContainText(ar.sync.offline);
  await expect(status).toContainText("٣");
  await expect(status).toContainText(ar.sync.waiting.few);
});

test("offline, a page that was never saved doesn't open", async ({
  page,
  context,
}) => {
  // Proves the browser really is offline in these tests: without this, the
  // test above could pass by reaching the server.
  await page.goto("/practice");
  await waitForOfflineCopy(page);

  await context.setOffline(true);

  await expect(page.goto("/practice/never-saved")).rejects.toThrow(
    "ERR_INTERNET_DISCONNECTED",
  );
  await expect(page.goto("/sign-in")).rejects.toThrow(
    "ERR_INTERNET_DISCONNECTED",
  );
});

test("the phone keeps the practice app and nothing else", async ({ page }) => {
  await page.goto("/practice");
  await waitForHomeWorker(page);
  // Visit the other pages online, then come back to the practice app.
  await page.goto("/sign-in");
  await page.goto("/teacher");
  await page.goto("/");
  await page.goto("/practice");

  const paths = await cachedPaths(page);

  expect(paths).toContain("/practice");
  expect(paths.filter((path) => !mayBeCached(path))).toEqual([]);

  // Only the practice app's own code: none of the teacher pages', which
  // signs teachers in with Clerk.
  const scripts = await cachedScripts(page);
  expect(scripts.length).toBeGreaterThan(0);
  expect(
    scripts.filter(({ text }) => holdsClerkCode(text)).map(({ path }) => path),
  ).toEqual([]);
});
