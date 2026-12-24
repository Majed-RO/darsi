import { expect, type Page, test } from "@playwright/test";

import { ar } from "@/messages/ar";
import { withName } from "@/messages/with-name";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { offerInstall } from "./helpers/install";
import { storeStudent, syncLine, waitForOfflineCopy } from "./helpers/offline";
import {
  answerNumber,
  questionNumbers,
  savedAttempts,
  signedInStudent,
  toArabicIndic,
} from "./helpers/practice";

// A student opens their subject for the first time: a welcome, then a few
// questions that find where to start in the unit, then the lesson to start
// with. The rules are tested in domain/diagnostic.test.ts; this follows the
// screens. The sample's unit tests two skills, "without brackets" then "with
// brackets", and each gets two questions, whose numbers are read from the
// screen.

const text = ar.practice.startingPoint;
const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };
const SUBJECT_URL = /\/practice#palestine\/math\/grade-7$/;
const UNIT_URL = /\/practice#palestine\/math\/grade-7\/order-of-operations$/;

function screenTitle(page: Page) {
  return page.getByRole("heading", { level: 1 });
}

/** The subject's link on the first screen. */
function subjectLink(page: Page) {
  return page.getByRole("link", { name: /الرياضيات/ });
}

async function expectQuestion(page: Page, number: number): Promise<void> {
  await expect(
    page.getByText(`${text.question}${toArabicIndic(String(number))}`, {
      exact: true,
    }),
  ).toBeVisible();
}

/** Answers the question on screen right, working it out from its text. */
async function answerRight(page: Page): Promise<void> {
  const question = page.getByRole("heading", { level: 2 });
  const hasBrackets = (await question.textContent())!.includes("(");
  const [a, b, c, d] = await questionNumbers(page);
  const right = hasBrackets
    ? (a! + b!) * c!
    : d === undefined
      ? a! + b! * c!
      : a! - b! * c! + d;
  await answerNumber(page, right, text.next);
}

/**
 * Answers "I don't know yet". The button ignores the second tap of a double
 * tap, so the test waits as long as reading a question takes at least.
 */
async function answerDidntKnow(page: Page): Promise<void> {
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: text.didntKnow }).click();
}

test("a new student is welcomed, answers a few questions, stops and goes on, and learns where to start", async ({
  page,
  context,
}) => {
  test.slow();
  const name = "ليلى";
  await signedInStudent(page, name);

  // The subject opens on the welcome, which leads to the guide too.
  await subjectLink(page).click();
  await expect(page).toHaveURL(UNIT_URL);
  await expect(screenTitle(page)).toHaveText(
    withName(text.welcome.title, name),
  );
  await expect(screenTitle(page)).toBeFocused();
  await expectNoSeriousA11yProblems(page);
  await page.getByRole("link", { name: ar.practice.guide.title }).click();
  await expect(screenTitle(page)).toHaveText(ar.practice.guide.title);
  await page.goBack();

  // The first question, with the focus on the screen's title.
  await page.getByRole("button", { name: text.welcome.begin }).click();
  await expect(screenTitle(page)).toHaveText(text.title);
  await expect(screenTitle(page)).toBeFocused();
  await expectQuestion(page, 1);
  await expect(
    page.getByRole("button", { name: text.next, exact: true }),
  ).toBeDisabled();
  await expectNoSeriousA11yProblems(page);

  // The next question takes the focus, and nothing says the last was right.
  await answerRight(page);
  await expectQuestion(page, 2);
  await expect(page.getByRole("heading", { level: 2 })).toBeFocused();
  // It takes the last one's place, and its empty field says what it waits
  // for, so it doesn't look stuck.
  await expect(page.getByText(text.question)).toHaveCount(1);
  await expect(page.getByText(ar.practice.keypad.empty)).toBeVisible();

  // The student stops: the unit's card leads back to the same question.
  await page.getByRole("link", { name: "الرياضيات" }).click();
  await expect(page).toHaveURL(SUBJECT_URL);
  await expectNoSeriousA11yProblems(page);
  await page.getByRole("link", { name: text.card.begun }).click();
  await expectQuestion(page, 2);

  // Offline, after a reload, it goes on from there too.
  await waitForOfflineCopy(page);
  await context.setOffline(true);
  await page.reload();
  await expectQuestion(page, 2);
  await answerRight(page);
  await expectQuestion(page, 3);
  await answerDidntKnow(page);
  await expectQuestion(page, 4);
  await answerDidntKnow(page);

  // The end: what the student knows, and the lesson to start with.
  await expect(
    page.getByRole("heading", { name: text.result.thanks }),
  ).toBeFocused();
  await expect(
    page
      .getByRole("list", { name: text.result.passed.one })
      .getByRole("listitem"),
  ).toHaveText(["ترتيب العمليات دون أقواس"]);
  await expectNoSeriousA11yProblems(page);

  // Four answers were saved, and go to the server once back online.
  const attempts = await savedAttempts(page);
  expect(attempts.map((a) => [a.kind, a.skill, a.level, a.correct])).toEqual([
    ["diagnostic", "without-brackets", 1, true],
    ["diagnostic", "without-brackets", 2, true],
    ["diagnostic", "with-brackets", 1, false],
    ["diagnostic", "with-brackets", 1, false],
  ]);
  expect(attempts.map((a) => a.answer).slice(2)).toEqual([
    "didnt-know",
    "didnt-know",
  ]);
  await context.setOffline(false);
  await expect(syncLine(page)).toHaveText(ar.sync.allSent);

  await page
    .getByRole("link", {
      name: `${text.result.start.before}ترتيب العمليات مع الأقواس${text.result.start.after}`,
    })
    .click();
  await expect(screenTitle(page)).toHaveText("ترتيب العمليات مع الأقواس");

  // Finished: the card is gone, and the subject opens on its units.
  await page.getByRole("link", { name: "الرياضيات" }).click();
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(
    "ترتيب العمليات",
  );
  await expect(page.getByText(text.card.about)).toHaveCount(0);
  await page.getByRole("link", { name: ar.practice.subjects.title }).click();
  await subjectLink(page).click();
  await expect(page).toHaveURL(SUBJECT_URL);
});

test("a student can go to the lessons first, and one who gets everything right may practise any skill", async ({
  page,
  context,
}) => {
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  await page.reload();
  await expect(subjectLink(page)).toBeVisible();
  await waitForOfflineCopy(page);
  // This student is only on the phone: sending their answers at the end would
  // open the sign-in page.
  await context.setOffline(true);

  // The lessons first: going back from one doesn't show the welcome again.
  await subjectLink(page).click();
  await page.getByRole("link", { name: text.welcome.browse }).click();
  await expect(page).toHaveURL(SUBJECT_URL);
  await page.getByRole("link", { name: "ترتيب العمليات مع الأقواس" }).click();
  await page.getByRole("link", { name: "الرياضيات" }).click();
  await expect(page).toHaveURL(SUBJECT_URL);

  // The card opens the starting point when the student wants it.
  await page.getByRole("link", { name: text.title }).click();
  await page.getByRole("button", { name: text.welcome.begin }).click();
  for (let number = 1; number <= 4; number++) {
    await expectQuestion(page, number);
    await answerRight(page);
  }
  await expect(
    page.getByRole("heading", { name: text.result.allRight }),
  ).toBeVisible();
  // The list of passed skills is left out: it would name them all.
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(0);

  // How to install Darsi: written steps, until the browser offers to do it.
  // Neither is in the app opened from the home screen.
  const { install } = ar.practice;
  const installButton = page.getByRole("button", { name: install.button });
  await expect(page.getByText(install.steps.android)).toBeVisible();
  await expect(page.getByText(install.online)).toBeVisible();
  await offerInstall(page, "dismissed");
  await expect(page.getByText(install.steps.android)).toHaveCount(0);
  await installButton.click();
  // The student closed the phone's window: the steps come back.
  await expect(page.getByText(install.steps.android)).toBeVisible();
  await offerInstall(page, "accepted");
  await installButton.click();
  await expect(page.getByText(install.accepted)).toBeVisible();
  await expect(installButton).toHaveCount(0);

  // A computer has no written steps, so only the button, while it's offered.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (X11; Linux x86_64) Chrome/143.0.0.0",
    });
  });
  await offerInstall(page, "dismissed");
  await installButton.click();
  await expect(installButton).toHaveCount(0);
  await expect(page.getByText(install.online)).toHaveCount(0);

  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      matchMedia(query === "(display-mode: standalone)" ? "all" : query);
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: text.result.allRight }),
  ).toBeVisible();
  await expect(page.getByText(install.steps.android)).toHaveCount(0);
  await expect(page.getByText(install.online)).toHaveCount(0);

  await page.getByRole("link", { name: text.result.lessons }).click();
  await expect(page).toHaveURL(SUBJECT_URL);
  await expect(page.getByText(text.card.about)).toHaveCount(0);
});

test("answers given in another tab meanwhile count from the next answer on", async ({
  page,
  context,
}) => {
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.goto("/practice#palestine/math/grade-7/order-of-operations");
    await tab.reload();
    await tab.getByRole("button", { name: text.welcome.begin }).click();
    await expectQuestion(tab, 1);
  }

  // The other tab answers the first skill's two questions.
  await answerDidntKnow(other);
  await expectQuestion(other, 2);
  await answerDidntKnow(other);
  await expectQuestion(other, 3);

  // This one still shows its first question. Once it's answered, the skill
  // stays as the other tab left it, and the next question is the third.
  await expectQuestion(page, 1);
  await answerRight(page);
  await expectQuestion(page, 3);
});

test("a unit without a starting point opens its subject", async ({ page }) => {
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  for (const unit of ["negatives-demo", "gone"]) {
    await page.goto(`/practice#palestine/math/grade-7/${unit}`);
    await page.reload();
    await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(
      "ترتيب العمليات",
    );
  }
});
