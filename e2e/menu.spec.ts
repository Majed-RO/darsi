import { expect, type Page, test } from "@playwright/test";

import { ar } from "@/messages/ar";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { TEST_CONTACT_EMAIL } from "./helpers/contact";
import { offerInstall } from "./helpers/install";
import { openMenu } from "./helpers/menu";
import { storeStudent, waitForOfflineCopy } from "./helpers/offline";

// The header and its side menu, on the student's pages: Darsi's own pages
// open from it, before anyone signs in and offline too.

const { about, contact, guide, install, student, subjects } = ar.practice;
const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };

function screenTitle(page: Page) {
  return page.getByRole("heading", { level: 1 });
}

/** Opens a page from the menu, which closes and leaves the focus on it. */
async function openFromMenu(page: Page, title: string) {
  const menu = await openMenu(page);
  await menu.getByRole("link", { name: title }).click();
  await expect(menu).toBeHidden();
  await expect(screenTitle(page)).toHaveText(title);
  await expect(screenTitle(page)).toBeFocused();
}

test("the menu opens each of Darsi's pages, offline too", async ({
  page,
  context,
}) => {
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  await page.reload();
  await expect(screenTitle(page)).toHaveText(subjects.title);
  await waitForOfflineCopy(page);
  // This student is only on the phone: a sync would open the sign-in page.
  await context.setOffline(true);
  await page.reload();
  await expect(screenTitle(page)).toHaveText(subjects.title);

  const menu = await openMenu(page);
  await expectNoSeriousA11yProblems(page);
  await expect(menu.getByText("سلمى")).toBeVisible();
  // Signing out needs the sign-in page, which isn't on the phone.
  await expect(menu.getByText(student.signOutOffline)).toBeVisible();
  await expect(menu.getByRole("link", { name: student.signOut })).toHaveCount(
    0,
  );

  // It closes with its button, with Escape and with a tap outside it, and
  // gives the focus back to the button that opened it.
  await menu.getByRole("button", { name: ar.menu.close }).click();
  await expect(menu).toBeHidden();
  await openMenu(page);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: ar.menu.open })).toBeFocused();
  await openMenu(page);
  // The menu is on the left: the right edge is the page behind it.
  await page.mouse.click(page.viewportSize()!.width - 5, 300);
  await expect(menu).toBeHidden();

  for (const { title } of [guide, about, contact, install]) {
    await openFromMenu(page, title);
    await expectNoSeriousA11yProblems(page);
  }
  await openFromMenu(page, contact.title);
  await expect(
    page.getByRole("link", { name: TEST_CONTACT_EMAIL }),
  ).toHaveAttribute("href", `mailto:${TEST_CONTACT_EMAIL}`);

  // The phone's back button walks back through them, then to the subjects.
  await page.goBack();
  await expect(screenTitle(page)).toHaveText(install.title);
  await page.getByRole("link", { name: subjects.title }).click();
  await expect(screenTitle(page)).toHaveText(subjects.title);
});

test("the install page has steps until the browser offers to install", async ({
  page,
}) => {
  await page.goto("/practice#install");
  await expect(page.getByText(install.steps.android)).toBeVisible();
  await offerInstall(page, "accepted");
  await expectNoSeriousA11yProblems(page);
  await page.getByRole("button", { name: install.button }).click();
  await expect(page.getByText(install.accepted)).toBeVisible();
  // Some phones add a new app only to their list of apps.
  await expect(page.getByText(install.toHomeScreen)).toBeVisible();
  await expect(page.getByText(install.about)).toHaveCount(0);
});

test("a page opened from the menu during a sign-out waits until the student is signed out", async ({
  page,
}) => {
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);

  // The server's answer to the sign-out is held back.
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/sign-in*", async (route) => {
    if (route.request().method() === "POST") await released;
    await route.continue();
  });
  const signingOut = page.waitForRequest(
    (request) =>
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/sign-in",
  );
  await page.goto("/sign-in?switch");
  await signingOut;

  const menu = await openMenu(page);
  await menu.getByRole("link", { name: subjects.title }).click();
  await expect(menu).toBeHidden();
  // Long enough for the page to open, if the link didn't wait.
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/\/sign-in$/);

  release();
  await expect(page).toHaveURL(/\/practice#?$/);
  // The phone names nobody either.
  await expect(
    page.getByRole("banner").getByText(student.nobody),
  ).toBeVisible();
});

test("before signing in, the sign-in page has the menu too", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await expect(
    page.getByRole("heading", { name: ar.studentSignIn.code.heading }),
  ).toBeVisible();
  await openFromMenu(page, about.title);
  await expect(page).toHaveURL(/\/practice#about$/);
  // Which version the phone runs: the content's part, after the code's one
  // where the build knows it.
  await expect(page.getByText(about.version)).toBeVisible();
  await expect(
    page.getByText(/^([0-9a-f]{7}-)?[0-9a-f]{7}$/, { exact: true }),
  ).toBeVisible();

  // Nobody is signed in: the menu leads back to the sign-in.
  const menu = await openMenu(page);
  await menu.getByRole("link", { name: student.signIn }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});
