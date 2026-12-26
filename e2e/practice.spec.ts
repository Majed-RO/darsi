import { expect, type Locator, type Page, test } from "@playwright/test";

import { ROUND_LENGTH } from "@/domain/practice-round";
import { ar } from "@/messages/ar";
import { withName } from "@/messages/with-name";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { storeStudent, syncLine, waitForOfflineCopy } from "./helpers/offline";
import {
  answerNumber,
  MULTIPLY,
  multiply,
  questionNumbers,
  savedAttempts,
  SKILL,
  signedInStudent,
  toArabicIndic,
} from "./helpers/practice";

// Journey 4: a student practises a skill in rounds of 5 questions, answered
// on Darsi's keypad or with buttons, with a second try after a wrong answer
// and the right answer after a second wrong one. A wrong answer shows its
// misconception's message, hints come on request, a second wrong answer shows
// the worked solution, and a repeated mistake suggests reviewing an earlier
// skill. Every answer is saved on the phone, so the waiting count grows,
// offline too, until a round ends or the phone comes back online and the
// answers go to the server (journey 5). The questions are the sample's
// (content-sample/): the test reads each question's numbers from the screen
// and works out the answer itself.

const text = ar.practice.round;

/**
 * What the last answer showed. Found by its explicit role, since the
 * keypad's answer field, an `<output>`, is a status too.
 */
function shown(page: Page) {
  return page.getByRole("main").locator('[role="status"]');
}

/**
 * How an answer's text is drawn, character by character in reading order: on
 * how many lines, and the characters drawn on a higher line than the one
 * before them, which a sentence never has.
 */
async function readingOrder(
  option: Locator,
): Promise<{ lines: number; climbs: string[] }> {
  return option.evaluate((button) => {
    const half = parseFloat(getComputedStyle(button).fontSize) / 2;
    const climbs: string[] = [];
    let lines = 0;
    let last: number | undefined;
    const texts = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode as Text;
      for (let i = 0; i < text.length; i++) {
        const range = document.createRange();
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const box = range.getBoundingClientRect();
        if (box.width === 0 || /\s/.test(text.data[i]!)) continue;
        const middle = box.top + box.height / 2;
        if (last === undefined || middle > last + half) lines++;
        else if (middle < last - half) climbs.push(text.data.slice(i));
        last = middle;
      }
    }
    return { lines, climbs };
  });
}

test("a student practises a round, with a second try, and the answers go to the server", async ({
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
  // At the round's end, its answers go to the server and leave the queue.
  await expect(syncLine(page)).toHaveText(ar.sync.allSent);

  // Offline, another round works and its answer waits on the phone.
  await waitForOfflineCopy(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(`${text.question}١${text.of}٥`)).toBeVisible();
  await multiply(page, true);
  await expect(shown(page)).toHaveText(withName(text.right.firstTry[0]!, name));
  await expect(syncLine(page)).toContainText(ar.sync.waiting.one);

  // Back online, it's sent at once (e2e/sync.spec.ts follows the sync).
  await context.setOffline(false);
  await expect(syncLine(page)).toHaveText(ar.sync.allSent);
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

  // The sample's demo skill asks for a sum, with three options, each a
  // sentence: only the right one takes the negative number's size from a.
  await page.goto(
    "/practice#palestine/math/grade-7/negatives-demo/read-expressions/practice",
  );
  const options = page.getByRole("group", { name: text.options });
  await expect(options.getByRole("button")).toHaveCount(3);
  const [a, b] = await questionNumbers(page);
  const calculation = `نطرح ${toArabicIndic(String(-b!))} من ${toArabicIndic(String(a))}،`;
  const right = options.getByRole("button").filter({ hasText: calculation });
  const wrong = options
    .getByRole("button")
    .filter({ hasNotText: calculation })
    .first();
  await expect(right).toHaveCount(1);

  // Each is read as one sentence, however narrow its button: a word or an
  // expression is never drawn above the one before it.
  for (const width of [312, 240, 180]) {
    await options.evaluate((group, px) => {
      (group as HTMLElement).style.width = `${px}px`;
    }, width);
    for (const option of await options.getByRole("button").all()) {
      const { lines, climbs } = await readingOrder(option);
      expect(climbs, `at ${width} px`).toEqual([]);
      if (width === 180) expect(lines).toBeGreaterThan(1);
    }
  }
  await options.evaluate((group) => group.removeAttribute("style"));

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

test("a right answer that is a sentence is shown as one", async ({ page }) => {
  await page.goto("/practice");
  await storeStudent(page, [
    { curriculum: "palestine", subject: "math", grade: 7 },
  ]);
  await page.goto("about:blank");
  await page.goto(
    "/practice#palestine/math/grade-7/negatives-demo/read-expressions/practice",
  );
  const options = page.getByRole("group", { name: text.options });
  const [a, b] = await questionNumbers(page);
  const size = toArabicIndic(String(-b!));
  const right = `نطرح ${size} من ${toArabicIndic(String(a))}،`;
  const wrong = options
    .getByRole("button")
    .filter({ hasNotText: right })
    .first();

  // The same wrong answer twice, so the right one is shown.
  for (let tryNumber = 1; tryNumber <= 2; tryNumber++) {
    await wrong.click();
    await page.getByRole("button", { name: text.check }).click();
  }
  const line = shown(page).locator("p").filter({ hasText: text.wrong });
  const answer = line.locator(":scope > *");
  await expect(answer).toHaveCount(1);
  await expect(answer).toContainText(right);
  for (const width of [312, 240, 180]) {
    await line.evaluate((p, px) => {
      p.style.width = `${px}px`;
    }, width);
    const { climbs } = await readingOrder(line);
    expect(climbs, `at ${width} px`).toEqual([]);
  }
});
