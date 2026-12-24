import { expect, type Page, test } from "@playwright/test";

import { ar } from "@/messages/ar";
import { withName } from "@/messages/with-name";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import {
  STORED_PIN,
  storeStudent,
  waitForOfflineCopy,
} from "./helpers/offline";
import {
  answerNumber,
  MULTIPLY,
  rightAnswer,
  savedAttempts,
  toArabicIndic,
} from "./helpers/practice";
import { unlock } from "./helpers/students";

// A week after a skill was mastered, or passed in the starting point, its
// review is offered. The phone's clock is moved forward instead of waiting.
// The rules are tested in domain/mastery.test.ts; this follows the screens.

const { review, round, skillState, startingPoint } = ar.practice;
const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };
const SUBJECT = "/practice#palestine/math/grade-7";
const SUBJECT_URL = /\/practice#palestine\/math\/grade-7$/;

/** The name `storeStudent` gives. */
const NAME = "سلمى";
const MULTIPLICATION = "ضرب عددين صغيرين";

const START = new Date("2027-01-03T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

/** Opens the practice app on the first day, for a student with no answers. */
async function openOnFirstDay(page: Page): Promise<void> {
  await page.clock.install({ time: START });
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.practice.subjects.title,
  );
  await waitForOfflineCopy(page);
  // This student is only on the phone: sending their answers would open the
  // sign-in page.
  await page.context().setOffline(true);
}

/** Waits for the subject's screen, with the student's progress read. */
async function expectSubject(page: Page): Promise<void> {
  await expect(
    page.getByRole("region", { name: "ترتيب العمليات" }),
  ).toBeVisible();
}

/**
 * Opens the subject this many days after the first, an hour later: long
 * enough without use for the app lock to ask for the PIN.
 */
async function openSubjectOnDay(page: Page, days: number): Promise<void> {
  await page.clock.setSystemTime(START.getTime() + days * DAY + DAY / 24);
  await page.goto("/practice");
  await unlock(page, NAME, STORED_PIN);
  await page.goto(SUBJECT);
  await expectSubject(page);
}

/** The two parts of a review's line: a new one, or one with a question left. */
type LineText = { before: string; after: string };

/** The line that offers a review, on the subject's screen or at an end. */
function reviewLine(page: Page, text: LineText = review.due) {
  return page.getByRole("link", { name: text.before });
}

/** The skill a review's line names. */
async function skillOffered(
  page: Page,
  text: LineText = review.due,
): Promise<string> {
  const line = (await reviewLine(page, text).textContent()) ?? "";
  return line.replace(text.before, "").replace(text.after, "");
}

async function expectQuestion(page: Page, number: number): Promise<void> {
  const shown = toArabicIndic(String(number));
  await expect(
    page.getByText(`${round.question}${shown}${round.of}٢`),
  ).toBeVisible();
}

const goOn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

test("a week after the starting point, the skills passed in it are offered for review, one at a time, offline", async ({
  page,
}) => {
  test.slow();
  await openOnFirstDay(page);
  await page.goto(`${SUBJECT}/order-of-operations`);
  await goOn(page, startingPoint.welcome.begin);
  for (let number = 1; number <= 4; number++) {
    await expect(
      page.getByText(
        `${startingPoint.question}${toArabicIndic(String(number))}`,
        { exact: true },
      ),
    ).toBeVisible();
    await answerNumber(page, await rightAnswer(page), startingPoint.next);
  }
  await expect(
    page.getByRole("heading", { name: startingPoint.result.allRight }),
  ).toBeVisible();

  await openSubjectOnDay(page, 6);
  await expect(reviewLine(page)).toHaveCount(0);
  await openSubjectOnDay(page, 7);
  await expect(reviewLine(page)).toHaveCount(1);
  await expectNoSeriousA11yProblems(page);
  const first = await skillOffered(page);

  // One question, with a hint, then the student leaves: the other one waits.
  await reviewLine(page).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(first);
  await expectQuestion(page, 1);
  await expect(
    page.getByRole("main").getByText(review.title, { exact: true }),
  ).toBeVisible();
  await expectNoSeriousA11yProblems(page);
  await goOn(page, round.hint.ask);
  await answerNumber(page, await rightAnswer(page));
  await expect(page.getByRole("button", { name: round.next })).toBeVisible();
  await page.getByRole("link", { name: "الرياضيات" }).click();
  expect(await skillOffered(page, review.oneLeft)).toBe(first);
  await reviewLine(page, review.oneLeft).click();
  await expectQuestion(page, 2);
  await answerNumber(page, await rightAnswer(page));
  await goOn(page, round.finish);

  // The hint before the student left still counts: no praise for a first try
  // each time. The skill stays known, and the other review is offered.
  await expect(page.getByRole("heading", { name: review.ended })).toBeFocused();
  await expect(
    page.getByText(withName(review.result.known, NAME)),
  ).toBeVisible();
  await expectNoSeriousA11yProblems(page);
  const second = await skillOffered(page);
  expect(second).not.toBe(first);

  // Mistakes in it: practice is offered, and nothing else to review.
  await reviewLine(page).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(second);
  for (const number of [1, 2]) {
    await expectQuestion(page, number);
    for (let attempt = 1; attempt <= 2; attempt++) {
      // Never a known misconception's answer.
      await answerNumber(page, (await rightAnswer(page)) + 1000);
    }
    await goOn(page, number === 1 ? round.next : round.finish);
  }
  const { before, after } = review.result.practise;
  await expect(page.getByText(`${before}${second}${after}`)).toBeVisible();
  await expect(reviewLine(page)).toHaveCount(0);
  await expectNoSeriousA11yProblems(page);
  await page.getByRole("link", { name: round.backTo.before }).click();
  await expect(page).toHaveURL(SUBJECT_URL);
  await expect(reviewLine(page)).toHaveCount(0);
  await expect(
    page
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: second }) })
      .getByRole("button"),
  ).toHaveAccessibleName(skillState.practising.title);

  const kinds = (await savedAttempts(page)).map(({ kind }) => kind);
  expect(kinds.filter((kind) => kind === "review")).toHaveLength(6);
});

test("a mastered skill's review ends with praise, and only once", async ({
  page,
}) => {
  test.slow();
  await openOnFirstDay(page);
  await page.goto(`${MULTIPLY}/practice`);
  for (let number = 1; number <= 5; number++) {
    await expect(
      page.getByText(
        `${round.question}${toArabicIndic(String(number))}${round.of}٥`,
      ),
    ).toBeVisible();
    await answerNumber(page, await rightAnswer(page));
    await goOn(page, number < 5 ? round.next : round.finish);
  }
  await expect(
    page.getByRole("heading", { name: round.summary.title }),
  ).toBeVisible();

  // Too early, the review's address opens the subject.
  await page.goto(`${MULTIPLY}/review`);
  await expectSubject(page);
  await expect(reviewLine(page)).toHaveCount(0);

  await openSubjectOnDay(page, 7);
  expect(await skillOffered(page)).toBe(MULTIPLICATION);
  await reviewLine(page).click();
  for (const number of [1, 2]) {
    await expectQuestion(page, number);
    await answerNumber(page, await rightAnswer(page));
    await goOn(page, number === 1 ? round.next : round.finish);
  }
  await expect(
    page.getByText(withName(review.result.clean, NAME)),
  ).toBeVisible();
  await expect(reviewLine(page)).toHaveCount(0);

  await openSubjectOnDay(page, 60);
  await expect(reviewLine(page)).toHaveCount(0);
});
