import { expect, type Page, test } from "@playwright/test";

import { ar } from "@/messages/ar";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { openMenu } from "./helpers/menu";
import {
  STORED_PIN,
  storeStudent,
  syncLine,
  waitForOfflineCopy,
} from "./helpers/offline";
import {
  answerNumber,
  MULTIPLY,
  questionNumbers,
  rightAnswer,
  savedAttempts,
  toArabicIndic,
} from "./helpers/practice";
import {
  addMath7,
  firstSignIn,
  greeting,
  newStudents,
  ownPin,
  tap,
  unlock,
} from "./helpers/students";

// Only the student opens their practice: Darsi asks for their PIN each time
// it's opened, and after 10 minutes without use. A new tab stands for opening
// Darsi again, since an opening belongs to its tab. The rules are tested in
// domain/app-lock.test.ts and client/app-lock.test.ts; this follows the
// screens.

const { lock, round, keypad } = ar.practice;
const pinText = ar.studentSignIn.pin;
const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };

/** The name `storeStudent` gives. */
const NAME = "سلمى";
const WRONG_PIN = "0000";

function subjects(page: Page) {
  return page.getByRole("heading", { name: ar.practice.subjects.title });
}

/** What the lock says about a PIN. */
function message(page: Page) {
  return page.getByRole("main").getByRole("alert");
}

/** The first digit of the lock's keypad, which a lockout disables. */
function firstKey(page: Page) {
  return page
    .getByRole("group", { name: ar.studentSignIn.keypad.label })
    .getByRole("button", { name: "1", exact: true });
}

/** Types a wrong PIN, and waits until its answer is on screen. */
async function typeWrongPin(page: Page): Promise<void> {
  await tap(page, WRONG_PIN);
  await expect(message(page)).toContainText(
    new RegExp(`${pinText.wrong}|${pinText.locked}`),
  );
}

test("opening Darsi again asks for the PIN, offline too, and a reload doesn't", async ({
  page,
  context,
}) => {
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  await page.reload();
  await expect(subjects(page)).toBeVisible();
  await waitForOfflineCopy(page);
  await context.setOffline(true);

  const opened = await context.newPage();
  await opened.goto("/practice");
  await expect(greeting(opened, NAME)).toBeFocused();
  await expect(opened.getByText(lock.hint)).toBeVisible();
  // The student's screen isn't there at all, not only hidden.
  await expect(
    opened.getByRole("main").getByText(ar.practice.subjects.title),
  ).toHaveCount(0);
  // Switching student needs the sign-in page, which doesn't open offline.
  await expect(opened.getByText(lock.switchOffline)).toBeVisible();
  await expect(
    opened.getByRole("link", { name: lock.switchStudent }),
  ).toHaveCount(0);
  await expectNoSeriousA11yProblems(opened);

  // What's the same for everyone opens without a PIN.
  const menu = await openMenu(opened);
  await menu.getByRole("link", { name: ar.practice.guide.title }).click();
  await expect(
    opened.getByRole("heading", { name: ar.practice.guide.title }),
  ).toBeVisible();
  await opened.goBack();

  await typeWrongPin(opened);
  await expect(message(opened)).toHaveText(pinText.wrong);
  await unlock(opened, NAME, STORED_PIN);
  await expect(subjects(opened)).toBeFocused();

  await opened.reload();
  await expect(subjects(opened)).toBeVisible();
  await expect(greeting(opened, NAME)).toHaveCount(0);
});

test("10 minutes without use lock a round, and the PIN brings back the same question", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2027-01-03T10:00:00Z") });
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  await page.goto(`${MULTIPLY}/practice`);
  await page.reload();
  const secondQuestion = page.getByText(
    `${round.question}${toArabicIndic("2")}${round.of}٥`,
  );
  await answerNumber(page, await rightAnswer(page));
  await page.getByRole("button", { name: round.next }).click();
  await expect(secondQuestion).toBeVisible();

  // A hint asked for, and a digit typed.
  await page.getByRole("button", { name: round.hint.ask }).click();
  const numbers = await questionNumbers(page);
  const typed = page.getByRole("group", { name: keypad.label });
  await typed.getByRole("button", { name: "٧", exact: true }).click();
  const answer = page.locator("output");
  await expect(answer).toHaveText("٧");

  // Used after 9 minutes, it's still open 9 minutes later.
  await page.clock.fastForward("09:00");
  await page.mouse.click(5, 5);
  await page.clock.fastForward("09:00");
  await expect(secondQuestion).toBeVisible();

  await page.clock.fastForward("01:00");
  await expect(greeting(page, NAME)).toBeFocused();
  await expect(secondQuestion).toBeHidden();
  await expect(answer).toBeHidden();
  await expectNoSeriousA11yProblems(page);

  await unlock(page, NAME, STORED_PIN);
  await expect(secondQuestion).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(await questionNumbers(page)).toEqual(numbers);
  await expect(answer).toHaveText("٧");

  // The hint still counts, and nothing was saved by locking.
  await page.getByRole("button", { name: keypad.delete }).click();
  await answerNumber(page, await rightAnswer(page));
  await expect(page.getByRole("button", { name: round.next })).toBeVisible();
  expect(
    (await savedAttempts(page)).map(({ hintsBefore }) => hintsBefore),
  ).toEqual([0, 1]);
});

test("reading the guide is using Darsi, so the way back doesn't ask for the PIN", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2027-01-03T10:00:00Z") });
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  await page.goto("/practice#guide");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: ar.practice.guide.title }),
  ).toBeVisible();

  await page.clock.fastForward("09:00");
  await page.mouse.click(5, 5);
  await page.clock.fastForward("09:00");
  await page.goto("/practice#palestine/math/grade-7");
  await expect(
    page.getByRole("region", { name: "ترتيب العمليات" }),
  ).toBeVisible();
  await expect(greeting(page, NAME)).toHaveCount(0);
});

test("5 wrong PINs lock Darsi out for 15 minutes, and opening it again doesn't help", async ({
  page,
  context,
}) => {
  await context.clock.install({ time: new Date("2027-01-03T10:00:00Z") });
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  await page.reload();
  await expect(subjects(page)).toBeVisible();
  await waitForOfflineCopy(page);
  await context.setOffline(true);

  const first = await context.newPage();
  await first.goto("/practice");
  await typeWrongPin(first);
  await typeWrongPin(first);
  await expect(message(first)).toHaveText(pinText.wrong);
  await typeWrongPin(first);
  await expect(message(first)).toContainText(pinText.triesLeft.two);
  await expect(message(first)).toContainText(lock.forgotten);

  // Closing Darsi doesn't start the count again.
  await first.close();
  const second = await context.newPage();
  await second.goto("/practice");
  await expect(message(second)).toHaveText(lock.forgotten);
  const beside = await context.newPage();
  await beside.goto("/practice");
  await expect(firstKey(beside)).toBeEnabled();
  await tap(second, WRONG_PIN);
  await expect(message(second)).toContainText(pinText.triesLeft.one);
  await tap(second, WRONG_PIN);
  await expect(message(second)).toContainText(pinText.locked);
  await expect(message(second)).toContainText("١٥");
  await expect(message(second)).toContainText(lock.forgotten);
  await expect(firstKey(second)).toBeDisabled();
  await expectNoSeriousA11yProblems(second);

  // A tab already open shows the lockout at once, before a PIN is typed.
  await expect(message(beside)).toContainText(pinText.locked);
  await expect(firstKey(beside)).toBeDisabled();
  await beside.close();

  await second.close();
  const third = await context.newPage();
  await third.goto("/practice");
  await expect(message(third)).toContainText(pinText.locked);
  await expect(firstKey(third)).toBeDisabled();

  // The minutes count down, and the keypad comes back by itself.
  await third.clock.fastForward("10:00");
  await expect(message(third)).toContainText(toArabicIndic("5"));
  await third.clock.fastForward("05:00");
  await expect(firstKey(third)).toBeEnabled();
  await expect(message(third)).toHaveText("");
  await unlock(third, NAME, STORED_PIN);
  await expect(subjects(third)).toBeVisible();
});

test("while Darsi is locked, waiting answers are sent, and another student can sign in", async ({
  page,
  context,
}) => {
  test.slow();
  const [slip] = await newStudents(page, "ليلى");
  await addMath7(page);
  // Signing in just asked for the PIN: the lock doesn't.
  await firstSignIn(page, slip!, "ليلى");
  await page.goto(`${MULTIPLY}/practice`);
  await waitForOfflineCopy(page);
  await context.setOffline(true);
  await answerNumber(page, await rightAnswer(page));
  await expect(page.getByRole("button", { name: round.next })).toBeVisible();
  await page.close();

  const opened = await context.newPage();
  await opened.goto("/practice");
  await expect(greeting(opened, "ليلى")).toBeVisible();
  await context.setOffline(false);
  await expect(syncLine(opened)).toHaveText(ar.sync.allSent);
  await expect(greeting(opened, "ليلى")).toBeVisible();

  // Her own PIN opens it, and another opening leads to the phone's list.
  await unlock(opened, "ليلى", ownPin(slip!));
  await expect(subjects(opened)).toBeVisible();
  const again = await context.newPage();
  await again.goto("/practice");
  await again.getByRole("link", { name: lock.switchStudent }).click();
  await expect(
    again.getByRole("heading", { name: ar.studentSignIn.students.heading }),
  ).toBeVisible();
});
