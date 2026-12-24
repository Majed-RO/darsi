import { expect, type Locator, type Page, test } from "@playwright/test";

import { ar } from "@/messages/ar";
import { withName } from "@/messages/with-name";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import {
  STORED_PIN,
  storeStudent,
  waitForOfflineCopy,
} from "./helpers/offline";
import { multiply, MULTIPLY, SKILL, toArabicIndic } from "./helpers/practice";
import { unlock } from "./helpers/students";

// A student sees where they are in each skill and what to do next, from the
// starting point to a mastered skill. The rules are tested in
// domain/mastery.test.ts and domain/learning-path.test.ts; this follows the
// screens. In the sample's unit, "with brackets" builds on "without
// brackets", which builds on multiplication.

const { nextStep, skillState, startWith, startingPoint, round } = ar.practice;
const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };
const SUBJECT = "/practice#palestine/math/grade-7";

/** The name `storeStudent` gives. */
const NAME = "سلمى";
const MULTIPLICATION = "ضرب عددين صغيرين";
const WITHOUT_BRACKETS = "ترتيب العمليات دون أقواس";

function screenTitle(page: Page) {
  return page.getByRole("heading", { level: 1 });
}

/** The sample's first unit, on the subject's screen. */
function unit(page: Page) {
  return page.getByRole("region", { name: "ترتيب العمليات" });
}

/** A skill's row in the unit's list. */
function row(page: Page, skill: string) {
  return unit(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: skill }) });
}

/**
 * The next step's card, by what it says above the skill's title: in a unit,
 * since each has its own, or at the end of a round.
 */
function card(within: Page | Locator, label: string) {
  return within.getByRole("link", { name: label });
}

/**
 * Waits for a round's question. Until it shows, the screen before it is still
 * there, whose headings aren't the question.
 */
async function expectQuestion(page: Page, number: number): Promise<void> {
  const shown = toArabicIndic(String(number));
  await expect(
    page.getByText(`${round.question}${shown}${round.of}٥`),
  ).toBeVisible();
}

/**
 * Answers a multiplication round's questions right, all of them unless said
 * otherwise, each after a hint if asked.
 */
async function playRound(
  page: Page,
  { from = 1, to = 5, hint = false } = {},
): Promise<void> {
  for (let number = from; number <= to; number++) {
    await expectQuestion(page, number);
    if (hint) await page.getByRole("button", { name: round.hint.ask }).click();
    await multiply(page, true);
    const next = number < 5 ? round.next : round.finish;
    await page.getByRole("button", { name: next }).click();
  }
}

test("of two tabs practising a skill, only the one that masters it says so", async ({
  page,
  context,
}) => {
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.goto(`${MULTIPLY}/practice`);
    await tab.reload();
    // A new tab asks for the student's PIN.
    if (tab === other) await unlock(tab, NAME, STORED_PIN);
    await expectQuestion(tab, 1);
  }
  // This student is only on the phone: sending their answers would open the
  // sign-in page.
  await context.setOffline(true);

  // Two of the four right answers needed in each tab, the last in the other
  // one; then each round goes on with hints, which count for nothing.
  await playRound(page, { to: 2 });
  await playRound(other, { to: 2 });
  await playRound(page, { from: 3, hint: true });
  await playRound(other, { from: 3, hint: true });

  const announced = withName(round.summary.mastered.before, NAME);
  await expect(
    page.getByText(withName(round.summary.verdict.few, NAME)),
  ).toBeVisible();
  await expect(page.getByText(announced)).toHaveCount(0);
  await expect(other.getByText(announced)).toBeVisible();
});

test("a student follows the next step from the starting point to a mastered skill, offline", async ({
  page,
  context,
}) => {
  test.slow();
  await page.goto("/practice");
  await storeStudent(page, [MATH_7]);
  await page.reload();
  await expect(screenTitle(page)).toHaveText(ar.practice.subjects.title);
  await waitForOfflineCopy(page);
  // This student is only on the phone: sending their answers would open the
  // sign-in page.
  await context.setOffline(true);

  // Before the starting point, nothing is known of the student: it's the next
  // step, and a lesson gives no advice about an earlier skill.
  await page.goto(`${SKILL}/with-brackets`);
  await expect(page.getByText(ar.practice.lesson.objective)).toBeVisible();
  await expect(page.getByRole("link", { name: startWith.go })).toHaveCount(0);
  await page.goto(SUBJECT);
  await unit(page).getByRole("link", { name: startingPoint.title }).click();
  await page.getByRole("button", { name: startingPoint.welcome.begin }).click();
  for (let number = 1; number <= 4; number++) {
    const shown = `${startingPoint.question}${toArabicIndic(String(number))}`;
    await expect(page.getByText(shown, { exact: true })).toBeVisible();
    // The button ignores the second tap of a double tap.
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: startingPoint.didntKnow }).click();
  }
  await expect(
    page.getByRole("heading", { name: startingPoint.result.thanks }),
  ).toBeVisible();

  // The subject suggests the first skill, and says why.
  await page.goto(SUBJECT);
  await expect(card(unit(page), nextStep.next)).toContainText(MULTIPLICATION);
  await expect(card(unit(page), nextStep.next)).toContainText(
    nextStep.reason["starting-point"],
  );

  // A tap on a skill's icon says what it means, inside its row.
  const icon = row(page, MULTIPLICATION).getByRole("button");
  await expect(icon).toHaveAccessibleName(skillState["not-started"].title);
  await icon.click();
  await expect(icon).toHaveAttribute("aria-expanded", "true");
  await expect(row(page, MULTIPLICATION)).toContainText(
    skillState["not-started"].text,
  );
  await expect(row(page, MULTIPLICATION)).toContainText(ar.practice.openLesson);
  await unit(page).getByText(ar.practice.icons.title).click();
  await expect(unit(page).getByText(skillState.assumed.text)).toBeVisible();
  await expectNoSeriousA11yProblems(page);
  await icon.click();
  await expect(row(page, MULTIPLICATION)).not.toContainText(
    skillState["not-started"].text,
  );

  // The other skills stay open, with the skill to start with.
  await page.goto(`${SKILL}/with-brackets`);
  await expect(page.getByText(startWith.before)).toContainText(
    WITHOUT_BRACKETS,
  );
  await expect(page.getByRole("link", { name: round.start })).toBeVisible();
  await expectNoSeriousA11yProblems(page);
  await page.getByRole("link", { name: startWith.go }).click();
  await expect(screenTitle(page)).toHaveText(WITHOUT_BRACKETS);
  await page.getByRole("link", { name: startWith.go }).click();
  await expect(screenTitle(page)).toHaveText(MULTIPLICATION);
  await expect(page.getByRole("link", { name: startWith.go })).toHaveCount(0);

  // A round of right answers makes the skill mastered, and says so by name.
  await page.goto(`${MULTIPLY}/practice`);
  await playRound(page);
  const { before, after } = round.summary.mastered;
  await expect(
    page.getByText(`${withName(before, NAME)}${MULTIPLICATION}${after}`),
  ).toBeVisible();
  await expect(
    page.getByText(withName(round.summary.verdict.all, NAME)),
  ).toHaveCount(0);
  await expect(card(page, nextStep.next)).toContainText(WITHOUT_BRACKETS);
  await expectNoSeriousA11yProblems(page);

  // Another round doesn't say it again.
  await page.getByRole("button", { name: round.summary.again }).click();
  await playRound(page);
  await expect(
    page.getByText(withName(round.summary.verdict.all, NAME)),
  ).toBeVisible();
  await expect(card(page, nextStep.next)).toHaveCount(0);

  // The next step opens the lesson; once practised, it's where to go on, and
  // it opens its questions. All of it is worked out again after a reload.
  await page.goto(SUBJECT);
  await expect(
    unit(page).getByText(`${ar.practice.subject.mastered}١`),
  ).toBeVisible();
  await expect(
    row(page, MULTIPLICATION).getByRole("button"),
  ).toHaveAccessibleName(skillState.mastered.title);
  await card(unit(page), nextStep.next).click();
  await expect(screenTitle(page)).toHaveText(WITHOUT_BRACKETS);
  await page.getByRole("link", { name: round.start }).click();
  await expectQuestion(page, 1);
  await multiply(page, false);
  await expect(page.getByRole("main").locator('[role="status"]')).toBeVisible();
  await page.goto(SUBJECT);
  await page.reload();
  await expect(
    row(page, WITHOUT_BRACKETS).getByRole("button"),
  ).toHaveAccessibleName(skillState.practising.title);
  await card(unit(page), nextStep.continue).click();
  await expect(page).toHaveURL(
    new RegExp(`${SKILL}/without-brackets/practice`),
  );
});
