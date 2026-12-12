import {
  expect,
  type Page,
  type Request,
  type Route,
  test,
} from "@playwright/test";

import { CHECK_TIMEOUT_MS } from "@/client/connection";
import { ar } from "@/messages/ar";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { createClass, signIn } from "./helpers/classes";
import {
  addStudent,
  digitsOf,
  greeting,
  MATH_7_LABEL,
  newStudents,
  readSlip,
  tap,
} from "./helpers/students";
import { TEST_USERS } from "./helpers/teachers";

// While a request runs, the page says so; when the connection drops during a
// teacher's form, the form says so and keeps what was typed. Synthetic names,
// and each test makes its own class.

const studentsText = ar.teacher.students;
const signInText = ar.studentSignIn;

// Darsi's own requests (a path is resolved against the base URL), leaving
// Clerk's to @clerk/testing's own routes.
const APP = "/**";

/**
 * Holds back the page's requests that `matches` picks until `release()`;
 * `held` resolves when the first one is waiting. Others go through.
 */
async function holdRequests(
  page: Page,
  matches: (request: Request) => boolean,
) {
  const held = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  const hold = async (route: Route) => {
    if (matches(route.request())) {
      held.resolve();
      await released.promise;
    }
    // The page may have given up on the request meanwhile.
    await route.fallback().catch(() => {});
  };
  await page.route(APP, hold);
  return {
    held: held.promise,
    release: async () => {
      released.resolve();
      await page.unroute(APP, hold);
    },
  };
}

/** A Server Action call to the page at `pathname`. */
function actionTo(pathname: string) {
  return (request: Request) =>
    request.method() === "POST" && new URL(request.url()).pathname === pathname;
}

/** The page's own messages (Next.js's route announcer is an alert too). */
function inMain(page: Page) {
  return page.getByRole("main");
}

test("a teacher's form shows it's busy, and says when the connection drops", async ({
  page,
}) => {
  test.slow();
  await signIn(page, TEST_USERS.teacher.email);
  await createClass(page);
  const classPath = new URL(page.url()).pathname;
  const addButton = page.getByRole("button", { name: studentsText.add });

  // Held back, the button keeps its label, shows a spinner and is busy.
  const request = await holdRequests(page, actionTo(classPath));
  await addStudent(page, "ليلى");
  await request.held;
  await expect(addButton).toHaveAttribute("aria-busy", "true");
  await expect(addButton).toBeDisabled();
  await expect(addButton.locator("svg")).toBeVisible();
  await expectNoSeriousA11yProblems(page);
  await request.release();
  await readSlip(page, "ليلى");
  await page.getByRole("button", { name: ar.teacher.slip.done }).click();
  await expect(addButton).toBeEnabled();
  await expect(addButton).not.toHaveAttribute("aria-busy");

  // The connection drops: the form says so and keeps the name.
  const drop = (route: Route) =>
    actionTo(classPath)(route.request())
      ? route.abort("internetdisconnected")
      : route.fallback();
  await page.route(APP, drop);
  await addStudent(page, "سامي");
  await expect(inMain(page).getByRole("alert")).toHaveText(
    ar.common.connectionLost,
  );
  await expect(page.getByLabel(studentsText.nameLabel)).toHaveValue("سامي");
  await expect(addButton).toBeEnabled();
  await expectNoSeriousA11yProblems(page);

  // Back online, the same press works and the message goes.
  await page.unroute(APP, drop);
  await addButton.click();
  await readSlip(page, "سامي");
  await expect(inMain(page).getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: ar.teacher.slip.done }).click();

  // A choice is kept too: the subject form, after a dropped connection.
  const classText = ar.teacher.class;
  const subjectField = page.getByLabel(classText.subjectLabel);
  await page.route(APP, drop);
  await subjectField.selectOption({ label: MATH_7_LABEL });
  await page.getByRole("button", { name: classText.add }).click();
  await expect(inMain(page).getByRole("alert")).toHaveText(
    ar.common.connectionLost,
  );
  await expect(subjectField.locator("option:checked")).toHaveText(MATH_7_LABEL);
  await page.unroute(APP, drop);
  await page.getByRole("button", { name: classText.add }).click();
  await expect(page.getByText(classText.allAdded)).toBeVisible();
});

test("a teacher's page shows a placeholder while its data loads", async ({
  page,
}) => {
  await signIn(page, TEST_USERS.teacher.email);
  const className = await createClass(page);
  const classPath = new URL(page.url()).pathname;
  await page.goto("/teacher");

  // The navigation's data is held back; its prefetch isn't.
  const request = await holdRequests(
    page,
    (request) =>
      new URL(request.url()).pathname === classPath &&
      request.headers()["next-router-prefetch"] === undefined,
  );
  await page.getByRole("link", { name: className }).click();
  await request.held;
  // No accessibility check here: Next.js sends the new page's <title> in the
  // response held back, so the page has none until it's released. The
  // placeholder itself is checked on the sign-in page below.
  await expect(inMain(page).getByRole("status")).toHaveText(ar.common.loading);
  await request.release();
  await expect(page.getByRole("heading", { name: className })).toBeVisible();
  await expect(inMain(page).getByRole("status")).toHaveCount(0);
});

test("the student's sign-in shows when it's loading and checking", async ({
  page,
}) => {
  test.slow();
  const [slip] = await newStudents(page, "هالة");
  if (!slip) throw new Error("no slip");

  // Opening the slip's link: the code is looked up behind a placeholder.
  const lookUp = await holdRequests(page, actionTo("/sign-in"));
  await page.goto(`/sign-in#${digitsOf(slip)}`);
  await lookUp.held;
  await expect(inMain(page).getByRole("status")).toHaveText(ar.common.loading);
  await lookUp.release();
  await expect(greeting(page, "هالة")).toBeVisible();

  // The PIN: the keypad waits, and the line under it says it's checking.
  const check = await holdRequests(page, actionTo("/sign-in"));
  await tap(page, slip.pin);
  await check.held;
  await expect(inMain(page).getByRole("status")).toHaveText(ar.common.checking);
  const keypad = page.getByRole("group", { name: signInText.keypad.label });
  for (const key of await keypad.getByRole("button").all()) {
    await expect(key).toBeDisabled();
  }
  await expectNoSeriousA11yProblems(page);
  await check.release();
  await expect(
    page.getByRole("heading", { name: signInText.choose.heading }),
  ).toBeVisible();
  await expect(inMain(page).getByRole("status")).toHaveCount(0);
});

/** The line at the top of the pages that need the server, while offline. */
function offlineNotice(page: Page) {
  return page.getByRole("status").filter({ hasText: ar.common.offline });
}

// Airplane mode: the phone says it's offline. A phone may leave a request
// waiting for minutes then, so the pages don't send one.
test("offline, a teacher's form says so at once, without sending the request", async ({
  page,
  context,
}) => {
  test.slow();
  await signIn(page, TEST_USERS.teacher.email);
  await createClass(page);
  const classPath = new URL(page.url()).pathname;
  const addButton = page.getByRole("button", { name: studentsText.add });
  const sent: string[] = [];
  page.on("request", (request) => {
    if (actionTo(classPath)(request)) sent.push(request.url());
  });

  // Offline: the line at the top, and the form's message at once.
  await context.setOffline(true);
  await expect(offlineNotice(page)).toBeVisible();
  await addStudent(page, "رنا");
  await expect(inMain(page).getByRole("alert")).toHaveText(
    ar.common.connectionLost,
  );
  await expect(page.getByLabel(studentsText.nameLabel)).toHaveValue("رنا");
  await expect(addButton).toBeEnabled();
  expect(sent).toEqual([]);
  await expectNoSeriousA11yProblems(page);

  // Back online, the line goes and the same press works.
  await context.setOffline(false);
  await expect(offlineNotice(page)).toHaveCount(0);
  await addButton.click();
  await readSlip(page, "رنا");
});

// Connected but no internet (Wi-Fi without a line, data with no signal, or a
// computer whose virtual adapters keep the browser "online"): the phone says
// it's online, so the server is asked first, and a check left unanswered is
// given up after its time limit instead of the form waiting a minute or more.
test("when the server doesn't answer the check, a teacher's form gives up without sending the request", async ({
  page,
}) => {
  test.slow();
  await signIn(page, TEST_USERS.teacher.email);
  await createClass(page);
  const classPath = new URL(page.url()).pathname;
  const addButton = page.getByRole("button", { name: studentsText.add });
  const sent: string[] = [];
  page.on("request", (request) => {
    if (actionTo(classPath)(request)) sent.push(request.url());
  });

  const check = await holdRequests(
    page,
    (request) =>
      request.method() === "HEAD" && new URL(request.url()).pathname === "/",
  );
  await addStudent(page, "دانة");
  await check.held;
  // Busy while the server is asked, then the message and the line.
  await expect(addButton).toHaveAttribute("aria-busy", "true");
  await expect(inMain(page).getByRole("alert")).toHaveText(
    ar.common.connectionLost,
    { timeout: CHECK_TIMEOUT_MS + 5_000 },
  );
  await expect(offlineNotice(page)).toBeVisible();
  await expect(page.getByLabel(studentsText.nameLabel)).toHaveValue("دانة");
  await expect(addButton).toBeEnabled();
  expect(sent).toEqual([]);
  await expectNoSeriousA11yProblems(page);

  // The server answers again: the next press clears the line and works.
  await check.release();
  await addButton.click();
  await readSlip(page, "دانة");
  await expect(offlineNotice(page)).toHaveCount(0);
});

// A link to another page asks for that page from the server, so it's
// checked like a form: the page stays, and the line says why.
test("a teacher's link waits for the server, and stays when it can't be reached", async ({
  page,
  context,
}) => {
  test.slow();
  await signIn(page, TEST_USERS.teacher.email);
  await createClass(page);
  const classUrl = page.url();
  const back = page.getByRole("link", { name: ar.teacher.class.back });

  // Offline: the link stays put at once.
  await context.setOffline(true);
  await back.click();
  await expect(offlineNotice(page)).toBeVisible();
  expect(page.url()).toBe(classUrl);
  await context.setOffline(false);
  await expect(offlineNotice(page)).toHaveCount(0);

  // The server doesn't answer the check: the link is busy, then gives up.
  const check = await holdRequests(
    page,
    (request) =>
      request.method() === "HEAD" && new URL(request.url()).pathname === "/",
  );
  await back.click();
  await check.held;
  await expect(back).toHaveAttribute("aria-busy", "true");
  await expect(offlineNotice(page)).toBeVisible({
    timeout: CHECK_TIMEOUT_MS + 5_000,
  });
  await expect(back).not.toHaveAttribute("aria-busy");
  expect(page.url()).toBe(classUrl);
  await expectNoSeriousA11yProblems(page);

  // The server answers again: the same link goes to the classes.
  await check.release();
  await back.click();
  await expect(
    page.getByRole("heading", { name: ar.teacher.classes.title }),
  ).toBeVisible();
  await expect(offlineNotice(page)).toHaveCount(0);
});

test("during a link's check, the last link clicked wins, and leaving the page cancels it", async ({
  page,
}) => {
  test.slow();
  await signIn(page, TEST_USERS.teacher.email);
  const first = await createClass(page);
  await page.goto("/teacher");
  const second = await createClass(page);
  await page.goto("/teacher");
  const classLink = (name: string) =>
    page.getByRole("link").filter({ hasText: name });
  const classHeading = (name: string) =>
    page.getByRole("heading", { level: 1, name });
  // A link waiting for the check, even on a page Next.js keeps hidden.
  const busyLinks = page.locator('a[aria-busy="true"]');
  const isCheck = (request: Request) =>
    request.method() === "HEAD" && new URL(request.url()).pathname === "/";

  // Two clicks during one check: the second one is followed.
  let check = await holdRequests(page, isCheck);
  await classLink(first).click();
  await check.held;
  await classLink(second).click();
  await expect(busyLinks).toHaveCount(1);
  await check.release();
  await expect(classHeading(second)).toBeVisible();
  const secondUrl = page.url();

  // A click, then the browser moves away during the check (Forward here,
  // Back alike): the click is dropped.
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: ar.teacher.classes.title }),
  ).toBeVisible();
  const firstPath = await classLink(first).getAttribute("href");
  const toFirst: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === firstPath) {
      toFirst.push(request.url());
    }
  });
  check = await holdRequests(page, isCheck);
  await classLink(first).click();
  await check.held;
  await page.goForward();
  await expect(classHeading(second)).toBeVisible();
  await check.release();
  // The link is no longer busy once the check has decided.
  await expect(busyLinks).toHaveCount(0);
  await expect(classHeading(second)).toBeVisible();
  expect(page.url()).toBe(secondUrl);
  expect(toFirst).toEqual([]);
});

test("offline, the student's sign-in says so at once", async ({
  page,
  context,
}) => {
  test.slow();
  const [slip] = await newStudents(page, "نور");
  if (!slip) throw new Error("no slip");
  await page.goto(`/sign-in#${digitsOf(slip)}`);
  await expect(greeting(page, "نور")).toBeVisible();

  await context.setOffline(true);
  await expect(offlineNotice(page)).toBeVisible();
  await tap(page, slip.pin);
  await expect(inMain(page).getByRole("alert")).toHaveText(
    ar.common.connectionLost,
  );
  const keypad = page.getByRole("group", { name: signInText.keypad.label });
  await expect(
    keypad.getByRole("button", { name: "1", exact: true }),
  ).toBeEnabled();
  await expectNoSeriousA11yProblems(page);
  await context.setOffline(false);
});
