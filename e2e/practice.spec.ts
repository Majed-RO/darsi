import { expect, type Page, test } from "@playwright/test";

import { toWesternDigits } from "@/domain/digits";
import { ROUND_LENGTH } from "@/domain/practice-round";
import { ar } from "@/messages/ar";
import { withName } from "@/messages/with-name";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { syncLine, waitForOfflineCopy } from "./helpers/offline";
import { addMath7, firstSignIn, newStudents } from "./helpers/students";

// Journey 4: a student practises a skill in rounds of 5 questions, answered
// on Darsi's keypad or with buttons, with a second try after a wrong answer
// and the right answer after a second wrong one. A wrong answer shows its
// misconception's message, hints come on request, a second wrong answer shows
// the worked solution, and a repeated mistake suggests reviewing an earlier
// skill. Every answer is saved on the phone, so the waiting count grows,
// offline too. The questions are the sample's (content-sample/): the test
// reads each question's numbers from the screen and works out the answer
// itself.

const text = ar.practice.round;
const SKILL = "/practice#palestine/math/grade-7/order-of-operations";
const MULTIPLY = `${SKILL}/multiply`;

/**
 * Signs a new student in, with the class's math added, and waits until the
 * practice app has opened: a jump to another address before then would be
 * undone by the sign-in's own page load still arriving.
 */
async function signedInStudent(page: Page, name: string): Promise<void> {
  const [slip] = await newStudents(page, name);
  await addMath7(page);
  await firstSignIn(page, slip!, name);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.practice.subjects.title,
  );
}

/** The question's numbers, in reading order, as Western numbers. */
async function questionNumbers(page: Page): Promise<number[]> {
  const question = page.getByRole("heading", { level: 2 });
  const shown = toWesternDigits((await question.textContent()) ?? "");
  return [...shown.matchAll(/-?[0-9]+/g)].map((match) => Number(match[0]));
}

/** Types a number on the answer keypad, minus key and all, and checks it. */
async function answerNumber(page: Page, value: number): Promise<void> {
  const keypad = page.getByRole("group", { name: ar.practice.keypad.label });
  for (const digit of String(Math.abs(value))) {
    const shown = toArabicIndic(digit);
    await keypad.getByRole("button", { name: shown, exact: true }).click();
  }
  if (value < 0) {
    await keypad
      .getByRole("button", { name: ar.practice.keypad.minus })
      .click();
  }
  await page.getByRole("button", { name: text.check }).click();
}

function toArabicIndic(digit: string): string {
  return String.fromCharCode(0x0660 + Number(digit));
}

/**
 * What the last answer showed. Found by its explicit role, since the
 * keypad's answer field, an `<output>`, is a status too.
 */
function shown(page: Page) {
  return page.getByRole("main").locator('[role="status"]');
}

/** Answers the multiplication on screen, right or wrong, and checks it. */
async function multiply(page: Page, right: boolean): Promise<void> {
  const [a, b] = await questionNumbers(page);
  const product = a! * b!;
  // Never a known misconception's answer (a + b): an unknown wrong one.
  await answerNumber(page, right ? product : product + 100);
}

/** The attempts saved on the phone, oldest first. */
async function savedAttempts(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("darsi");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<{ attempt: Record<string, unknown> }[]>(
      (resolve, reject) => {
        const request = db
          .transaction("attempts")
          .objectStore("attempts")
          .getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    db.close();
    return rows
      .map((row) => row.attempt)
      .sort((a, b) => String(a.answeredAt).localeCompare(String(b.answeredAt)));
  });
}

test("a student practises a round, with a second try, and the answers wait on the phone", async ({
  page,
  context,
}) => {
  test.slow();
  const name = "ليلى";
  await signedInStudent(page, name);

  // The lesson leads to practice.
  await page.goto(MULTIPLY);
  await page.getByRole("link", { name: text.start }).click();
  await expect(page).toHaveURL(new RegExp(`${MULTIPLY}/practice$`));
  await expect(page.getByText(`${text.question}١${text.of}٥`)).toBeVisible();
  await expectNoSeriousA11yProblems(page);

  // 1: right on the first try. On a small phone, the question, the keypad
  // and the check button fit on the screen as it opens, with no scrolling.
  const check = page.getByRole("button", { name: text.check });
  await expect(check).toBeDisabled();
  await expect(check).toBeInViewport({ ratio: 1 });
  await expect(
    page.getByRole("link", { name: "ضرب عددين صغيرين" }),
  ).toBeInViewport();
  // The praise calls the student by name.
  await multiply(page, true);
  await expect(shown(page)).toHaveText(withName(text.right.firstTry[0]!, name));
  await expect(syncLine(page)).toContainText(ar.sync.waiting.one);
  await page.getByRole("button", { name: text.next }).click();

  // 2: wrong twice, so the right answer is shown.
  const [a, b] = await questionNumbers(page);
  await multiply(page, false);
  await expect(shown(page)).toHaveText(text.tryAgain[1]!);
  await expect(page.getByRole("heading", { level: 2 })).toBeFocused();
  await multiply(page, false);
  await expect(shown(page)).toContainText(text.wrong);
  await expect(shown(page).locator("bdi")).toHaveText(
    String(a! * b!).replace(/[0-9]/g, toArabicIndic),
  );
  await expectNoSeriousA11yProblems(page);
  await page.getByRole("button", { name: text.next }).click();

  // 3: right on the second try. The praise says so.
  await multiply(page, false);
  await expect(shown(page)).toHaveText(withName(text.tryAgain[2]!, name));
  await multiply(page, true);
  await expect(shown(page)).toHaveText(text.right.secondTry[2]!);
  await page.getByRole("button", { name: text.next }).click();

  // 4 and 5: right, each with another praise, then the summary.
  await multiply(page, true);
  await expect(shown(page)).toHaveText(text.right.firstTry[3]!);
  await page.getByRole("button", { name: text.next }).click();
  await expect(page.getByText(`${text.question}٥${text.of}٥`)).toBeVisible();
  await multiply(page, true);
  await page.getByRole("button", { name: text.finish }).click();
  const summary = page.getByRole("heading", { name: text.summary.title });
  await expect(summary).toBeFocused();
  await expect(
    page.getByText(`${text.summary.firstTry}٣${text.of}٥`),
  ).toBeVisible();
  await expect(
    page.getByText(withName(text.summary.verdict.most, name)),
  ).toBeVisible();
  await expectNoSeriousA11yProblems(page);

  // Every answer was saved: 7 tries at 5 questions, for this student.
  const attempts = await savedAttempts(page);
  expect(attempts).toHaveLength(7);
  expect(attempts.map((a) => [a.tryNumber, a.correct])).toEqual([
    [1, true],
    [1, false],
    [2, false],
    [1, false],
    [2, true],
    [1, true],
    [1, true],
  ]);
  expect(new Set(attempts.map((a) => a.itemKey)).size).toBe(5);
  expect(new Set(attempts.map((a) => a.studentId)).size).toBe(1);
  expect(attempts[1]).toMatchObject({
    kind: "practice",
    curriculum: "palestine",
    subject: "math",
    grade: 7,
    unit: "order-of-operations",
    skill: "multiply",
    templateId: "multiply-two",
    level: 1,
    numbers: { a, b },
    answer: String(a! * b! + 100),
    misconceptionId: null,
    hintsBefore: 0,
  });
  await expect(syncLine(page)).toContainText(`٧${ar.sync.waiting.few}`);

  // Offline, another round works and its answers wait too.
  await waitForOfflineCopy(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(`${text.question}١${text.of}٥`)).toBeVisible();
  await multiply(page, true);
  await expect(shown(page)).toHaveText(withName(text.right.firstTry[0]!, name));
  await expect(syncLine(page)).toContainText(`٨${ar.sync.waiting.few}`);
  await context.setOffline(false);
});

/** A number in Arabic-Indic digits, as the screen draws it. */
function arabic(value: number): string {
  return String(value).replace(/[0-9]/g, toArabicIndic);
}

const WITHOUT_BRACKETS = `${SKILL}/without-brackets`;

test("a wrong answer shows its misconception, hints come on request, and two wrong answers show the worked solution", async ({
  page,
}) => {
  test.slow();
  await signedInStudent(page, "سلمى");
  await page.goto(`${WITHOUT_BRACKETS}/practice`);
  await expect(page.getByText(`${text.question}١${text.of}٥`)).toBeVisible();
  const [a, b, c] = await questionNumbers(page);

  // Two hints, one at a time, each taking the focus; then no more.
  await page.getByRole("button", { name: text.hint.ask }).click();
  const hint = (number: number) =>
    page
      .getByRole("listitem")
      .filter({ hasText: `${text.hint.label}${arabic(number)}` });
  await expect(hint(1)).toContainText("أي العمليتين نبدأ بها");
  await expect(hint(1)).toBeFocused();
  await page.getByRole("button", { name: text.hint.another }).click();
  await expect(hint(2)).toContainText("ابدأ بالضرب");
  await expect(hint(2)).toBeFocused();
  await expect(
    page.getByRole("button", { name: text.hint.another }),
  ).toHaveCount(0);
  await expectNoSeriousA11yProblems(page);

  // Adding b and c instead of multiplying them, except where that gives the
  // right answer (b = c = 2): then adding first, the other misconception.
  const right = a! + b! * c!;
  const addedInstead = a! + b! + c! !== right;
  const mistake = addedInstead ? a! + b! + c! : (a! + b!) * c!;
  const message = addedInstead
    ? "بدل أن تضربهما"
    : "يبدو أنك جمعت أولًا. في هذه العبارة نبدأ بالضرب، ثم نجمع.";
  await answerNumber(page, mistake);
  await expect(shown(page)).toContainText(message);
  await expect(shown(page)).toContainText(text.tryAgain[0]!);

  // The same mistake again: its message, the right answer and the worked
  // solution, step by step, ending with the right answer.
  await answerNumber(page, mistake);
  await expect(shown(page)).toContainText(message);
  await expect(shown(page)).toContainText(`${text.wrong}${arabic(right)}`);
  const solution = page.getByRole("region", { name: text.solution });
  await expect(solution.getByRole("listitem")).toHaveCount(2);
  await expect(solution.getByRole("listitem").last()).toContainText(
    arabic(right),
  );

  // At the easiest level, the skill's second explanation opens in place.
  await page.getByText(text.anotherWay).click();
  await expect(page.getByText("مجموعات متساوية")).toBeVisible();
  await expectNoSeriousA11yProblems(page);

  // Both tries were saved with the hints seen and the misconception shown.
  const attempts = await savedAttempts(page);
  expect(attempts.map((t) => [t.tryNumber, t.hintsBefore])).toEqual([
    [1, 2],
    [2, 2],
  ]);
  expect(attempts.map((t) => t.misconceptionId)).toEqual(
    Array(2).fill(addedInstead ? "added-instead" : "left-to-right"),
  );
  expect(attempts[0]).toMatchObject({
    skill: "without-brackets",
    ambiguousMisconceptionIds: [],
  });
});

test("the same misconception on two questions suggests reviewing an earlier skill", async ({
  page,
}) => {
  test.slow();
  const name = "مريم";
  await signedInStudent(page, name);
  await page.goto(`${WITHOUT_BRACKETS}/practice`);
  const suggestion = page.getByText(
    `${text.suggestReview.before}ضرب عددين صغيرين${text.suggestReview.after}`,
  );

  // Adding b and c instead of multiplying them, on two questions; each time
  // right on the second try. Where adding gives the right answer (b = c = 2),
  // adding first instead, whose entry suggests no review. So no question is
  // right at once, and the round never steps up to the next level's template.
  let matched = 0;
  for (let question = 1; matched < 2; question++) {
    expect(question, "two questions to add b and c on").toBeLessThanOrEqual(
      ROUND_LENGTH,
    );
    await expect(
      page.getByText(`${text.question}${arabic(question)}${text.of}٥`),
    ).toBeVisible();
    const [a, b, c] = await questionNumbers(page);
    if (b! + c! !== b! * c!) {
      await answerNumber(page, a! + b! + c!);
      await expect(shown(page)).toContainText("بدل أن تضربهما");
      matched++;
    } else {
      await answerNumber(page, (a! + b!) * c!);
      await expect(shown(page)).toContainText("يبدو أنك جمعت أولًا");
    }
    await answerNumber(page, a! + b! * c!);
    await expect(
      page.getByRole("button", {
        name: new RegExp(`^(${text.next}|${text.finish})$`),
      }),
    ).toBeVisible();
    if (matched < 2) {
      // Not before the mistake repeats.
      await expect(suggestion).toHaveCount(0);
      await page.getByRole("button", { name: text.next }).click();
    }
  }
  await expect(suggestion).toBeVisible();
  await expectNoSeriousA11yProblems(page);

  // The suggestion opens the earlier skill's lesson, which leads back.
  await page.getByRole("link", { name: text.suggestReview.go }).click();
  await expect(page).toHaveURL(
    new RegExp(`${MULTIPLY}/review-for/without-brackets$`),
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "ضرب عددين صغيرين",
  );
  await expect(
    page.getByRole("link", { name: "ترتيب العمليات دون أقواس" }),
  ).toHaveAttribute(
    "href",
    "#palestine/math/grade-7/order-of-operations/without-brackets/practice",
  );

  // Its round is recorded as a suggested review.
  await page.getByRole("link", { name: text.start }).click();
  await expect(page).toHaveURL(
    new RegExp(`${MULTIPLY}/review-for/without-brackets/practice$`),
  );
  // Right on the first try after a hint: helped, but still praised as a
  // first try.
  await page.getByRole("button", { name: text.hint.ask }).click();
  await multiply(page, true);
  await expect(shown(page)).toHaveText(withName(text.right.firstTry[0]!, name));
  const attempts = await savedAttempts(page);
  expect(attempts.at(-1)).toMatchObject({
    kind: "suggested-review",
    skill: "multiply",
    tryNumber: 1,
    hintsBefore: 1,
  });
  expect(
    attempts
      .filter((t) => t.skill === "without-brackets")
      .every((t) => t.kind === "practice"),
  ).toBe(true);
});

test("a choice question is answered with its buttons", async ({ page }) => {
  test.slow();
  await signedInStudent(page, "هدى");

  // The sample's demo skill asks for a sum, with three options.
  await page.goto(
    "/practice#palestine/math/grade-7/negatives-demo/read-expressions/practice",
  );
  const options = page.getByRole("group", { name: text.options });
  await expect(options.getByRole("button")).toHaveCount(3);
  const [a, b] = await questionNumbers(page);
  const sum = String(a! + b!).replace(/[0-9]/g, toArabicIndic);
  const right = options.getByRole("button", { name: sum, exact: true });
  const wrong = options
    .getByRole("button")
    .filter({ hasNotText: new RegExp(`^${sum}$`) })
    .first();

  // Choosing marks the button, and "check" sends it. Each wrong option is a
  // misconception's answer, so its message comes before "try again".
  await wrong.click();
  await expect(wrong).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: text.check }).click();
  const parts = shown(page).locator(":scope > *");
  await expect(parts).toHaveCount(2);
  await expect(parts.last()).toHaveText(text.tryAgain[0]!);
  await expect(right).toHaveAttribute("aria-pressed", "false");
  await right.click();
  await page.getByRole("button", { name: text.check }).click();
  await expect(shown(page)).toHaveText(text.right.secondTry[0]!);
  await expectNoSeriousA11yProblems(page);
});
