import { expect, type Page, test } from "@playwright/test";

import { toWesternDigits } from "@/domain/digits";
import { ar } from "@/messages/ar";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { syncLine, waitForOfflineCopy } from "./helpers/offline";
import { addMath7, firstSignIn, newStudents } from "./helpers/students";

// Journey 4's start: a student practises a skill in rounds of 5 questions,
// answered on Darsi's keypad or with buttons, with a second try after a
// wrong answer and the right answer after a second wrong one. Every answer is
// saved on the phone, so the waiting count grows, offline too. The questions
// are the sample's (content-sample/): the test reads each question's numbers
// from the screen and works out the answer itself.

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
  await signedInStudent(page, "ليلى");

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
  await multiply(page, true);
  await expect(shown(page)).toHaveText(text.right.firstTry[0]!);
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
  await expect(shown(page)).toHaveText(text.tryAgain[0]!);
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
  await expect(page.getByText(text.summary.verdict.most)).toBeVisible();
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
  await expect(shown(page)).toHaveText(text.right.firstTry[0]!);
  await expect(syncLine(page)).toContainText(`٨${ar.sync.waiting.few}`);
  await context.setOffline(false);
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

  // Choosing marks the button, and "check" sends it.
  await wrong.click();
  await expect(wrong).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: text.check }).click();
  await expect(shown(page)).toHaveText(text.tryAgain[0]!);
  await expect(right).toHaveAttribute("aria-pressed", "false");
  await right.click();
  await page.getByRole("button", { name: text.check }).click();
  await expect(shown(page)).toHaveText(text.right.secondTry[0]!);
  await expectNoSeriousA11yProblems(page);
});
