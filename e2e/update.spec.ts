import { expect, type Page, test } from "@playwright/test";

import { ar } from "@/messages/ar";

import { serveDeployments, type Site } from "./helpers/deployments";
import { storeStudent, waitForOfflineCopy } from "./helpers/offline";
import {
  multiply,
  MULTIPLY,
  savedAttempts,
  toArabicIndic,
} from "./helpers/practice";
import { greeting } from "./helpers/students";

// Journey 9 (ADR 013): a new version of Darsi, with changed lessons, reaches
// the phone. It downloads while Darsi is open, and is used the next time
// Darsi opens, unless it's open in another tab. The rules around it are
// tested in client/update.test.ts; this follows a real service worker.

const { round } = ar.practice;
const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };
const LESSON = "ضرب عددين صغيرين";
const NEW_LESSON = "درس الضرب الجديد";
const NEW_CONTENT_VERSION = "0123456789abcdef";

let site: Site;
test.beforeEach(async ({ baseURL }) => {
  site = await serveDeployments(baseURL!);
});
test.afterEach(async () => {
  await site.close();
});

function screenTitle(page: Page) {
  return page.getByRole("heading", { level: 1 });
}

/** Whether the phone holds a new version that no page uses yet. */
function hasWaitingVersion(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const registration =
      await navigator.serviceWorker.getRegistration("/practice");
    return Boolean(registration?.waiting);
  });
}

async function expectQuestion(page: Page, number: number): Promise<void> {
  const shown = toArabicIndic(String(number));
  await expect(
    page.getByText(`${round.question}${shown}${round.of}٥`),
  ).toBeVisible();
}

/** The content each saved answer was given with, oldest first. */
async function contentVersions(page: Page): Promise<unknown[]> {
  return (await savedAttempts(page)).map((attempt) => attempt.contentVersion);
}

test("a new version downloads during a round, and is used the next time Darsi opens, offline too", async ({
  page,
  context,
}) => {
  await page.goto(`${site.origin}/practice`);
  await storeStudent(page, [MATH_7]);
  await waitForOfflineCopy(page);
  await page.goto(`${site.origin}${MULTIPLY}`);
  await page.reload();
  await expect(screenTitle(page)).toHaveText(LESSON);
  await page.goto(`${site.origin}${MULTIPLY}/practice`);
  await expectQuestion(page, 1);
  await multiply(page, true);
  await expect(page.getByRole("button", { name: round.next })).toBeVisible();
  const [oldVersion] = await contentVersions(page);

  site.deploy({
    [LESSON]: NEW_LESSON,
    [String(oldVersion)]: NEW_CONTENT_VERSION,
  });

  // This opening is still the old version, and stays so while it downloads
  // the new one, whatever the student does.
  await page.reload();
  await expectQuestion(page, 1);
  await expect.poll(() => hasWaitingVersion(page)).toBe(true);
  await multiply(page, true);
  await page.getByRole("button", { name: round.next }).click();
  await expectQuestion(page, 2);
  expect(await contentVersions(page)).toEqual([oldVersion, oldVersion]);

  // The next one is the new version, at the same address, without another
  // PIN, and with the answers still there.
  await context.setOffline(true);
  await page.goto(`${site.origin}${MULTIPLY}`);
  await page.reload();
  await expect(screenTitle(page)).toHaveText(NEW_LESSON);
  await expect(page).toHaveURL(`${site.origin}${MULTIPLY}`);
  expect(await hasWaitingVersion(page)).toBe(false);
  await page.goto(`${site.origin}${MULTIPLY}/practice`);
  await expectQuestion(page, 1);
  await multiply(page, true);
  await expect(page.getByRole("button", { name: round.next })).toBeVisible();
  expect(await contentVersions(page)).toEqual([
    oldVersion,
    oldVersion,
    NEW_CONTENT_VERSION,
  ]);
});

test("the menu can't be used until Darsi has settled on a version", async ({
  page,
}) => {
  await page.goto(`${site.origin}/practice`);
  await waitForOfflineCopy(page);
  // The browser never says which versions it has, so Darsi waits for its 3
  // seconds.
  await page.addInitScript(() => {
    ServiceWorkerContainer.prototype.getRegistration = () =>
      new Promise(() => {});
  });
  await page.reload();

  const open = page.getByRole("button", { name: ar.menu.open });
  await expect(open).toBeVisible();
  await expect(open.click({ timeout: 1000 })).rejects.toThrow("Timeout");
  await open.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a new version waits while Darsi is open in another tab", async ({
  page,
  context,
}) => {
  await page.goto(`${site.origin}/practice`);
  await storeStudent(page, [MATH_7]);
  await waitForOfflineCopy(page);
  await page.goto(`${site.origin}${MULTIPLY}`);
  await page.reload();
  await expect(screenTitle(page)).toHaveText(LESSON);
  site.deploy({ [LESSON]: NEW_LESSON });
  await page.reload();
  await expect.poll(() => hasWaitingVersion(page)).toBe(true);

  // Another tab opens: neither it nor the first one changes.
  const beside = await context.newPage();
  await beside.goto(`${site.origin}/practice`);
  await expect(greeting(beside, "سلمى")).toBeVisible();
  expect(await hasWaitingVersion(beside)).toBe(true);
  await page.reload();
  await expect(screenTitle(page)).toHaveText(LESSON);
  expect(await hasWaitingVersion(page)).toBe(true);

  // With that tab closed, the next opening changes.
  await beside.close();
  await page.reload();
  await expect(screenTitle(page)).toHaveText(NEW_LESSON);
});
