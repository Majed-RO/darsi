import { expect, type Locator, type Page, test } from "@playwright/test";

import { formatInteger, toWesternDigits } from "@/domain/digits";
import { ar } from "@/messages/ar";
import { arabicPluralForm } from "@/messages/plural";
import { SUBTRACTION_SIGN, WORD_JOINER } from "@/ui/math-text";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { storeStudent } from "./helpers/offline";

// How the browser actually draws numbers and expressions (ADR 011). The
// markup is unit-tested; this measures the rendering, in the sample's draft
// demo lesson, whose expressions have negative numbers, subtraction and
// absolute values: "4 + -7 = -3", "-2 - 3 = -5", "6 - -5 = 11" and
// "|-3| = |3|", in reading order.

const LESSON =
  "/practice#palestine/math/grade-7/negatives-demo/read-expressions";

/** The screen x of each character of an element's text, in logical order. */
function characterPositions(element: Locator): Promise<number[]> {
  return element.evaluate((el) => {
    const text = el.firstChild;
    if (!text) throw new Error("The element has no text");
    return Array.from({ length: text.textContent?.length ?? 0 }, (_, i) => {
      const range = document.createRange();
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      return range.getBoundingClientRect().left;
    });
  });
}

/** The lesson's examples: its bulleted list, one expression per item. */
function examples(page: Page): Locator {
  return page.getByRole("main").locator("ul > li > bdi");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/practice");
  await storeStudent(page, [
    { curriculum: "palestine", subject: "math", grade: 7 },
  ]);
  await page.goto(LESSON);
  await page.reload();
  await expect(examples(page)).toHaveCount(4);
});

test("an expression reads right to left: its first number is drawn rightmost", async ({
  page,
}) => {
  const first = examples(page).first();
  await expect(first).toHaveAttribute("dir", "rtl");
  // ٤, then ٧-, then ٣-, each further left than the one before.
  const numbers = first.locator("bdi");
  await expect(numbers).toHaveText(["٤", "-٧", "-٣"]);
  const rights = await numbers.evaluateAll((elements) =>
    elements.map((el) => el.getBoundingClientRect().right),
  );
  expect(rights).toEqual([...rights].sort((a, b) => b - a));
});

test("every negative number is drawn ٥-, with its minus sign on the right", async ({
  page,
}) => {
  const negatives = page
    .getByRole("main")
    .locator("bdi bdi", { hasText: /^-/ })
    .filter({ visible: true });
  // -7 in the text, the examples' six, the quick check's -2 (its answer,
  // -5, stays hidden until asked for).
  await expect(negatives).toHaveCount(8);
  for (const negative of await negatives.all()) {
    const [minus, ...digits] = await characterPositions(negative);
    for (const digit of digits) expect(minus).toBeGreaterThan(digit);
  }
});

test("subtraction is drawn with its own, wider sign than a negative's minus", async ({
  page,
}) => {
  // "-2 - 3 = -5": the subtraction sits between ٢- and ٣.
  const example = examples(page).nth(1);
  const subtraction = example.getByText(SUBTRACTION_SIGN, { exact: true });
  await expect(subtraction).toHaveCount(1);
  const negative = example.locator("bdi").first();
  await expect(negative).toHaveText("-٢");

  const subtractionWidth = await subtraction.evaluate(
    (el) => el.getBoundingClientRect().width,
  );
  const minusWidth = await negative.evaluate((el) => {
    const range = document.createRange();
    range.setStart(el.firstChild!, 0);
    range.setEnd(el.firstChild!, 1);
    return range.getBoundingClientRect().width;
  });
  expect(subtractionWidth).toBeGreaterThan(minusWidth * 1.3);

  // And it stays between the two numbers: right of ٣, left of ٢-.
  const [subtractionBox, negativeBox, threeBox] = await Promise.all([
    subtraction.boundingBox(),
    negative.boundingBox(),
    example.locator("bdi").nth(1).boundingBox(),
  ]);
  expect(subtractionBox!.x).toBeLessThan(negativeBox!.x);
  expect(subtractionBox!.x).toBeGreaterThan(threeBox!.x);
});

test("an absolute value's bars are drawn around its number, with a gap, and stay with it", async ({
  page,
}) => {
  // "|-3| = |3|": ٣- between its bars, then "=" and ٣ between its own.
  const example = examples(page).nth(3);
  const drawn = await example.evaluate((el, joiner) => {
    const boxes: { text: string; left: number; right: number }[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (let i = 0; i < node.textContent!.length; i++) {
        const text = node.textContent![i]!;
        if (text === " " || text === joiner) continue;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const { left, right } = range.getBoundingClientRect();
        boxes.push({ text, left, right });
      }
    }
    return boxes;
  }, WORD_JOINER);
  // From right to left, as a student reads it.
  const fromRight = [...drawn].sort((p, q) => q.right - p.right);
  expect(fromRight.map(({ text }) => text).join("")).toBe("|-٣|=|٣|");
  // The gaps keep a bar from looking like one more ١.
  const [barOpen, minus, three, barClose] = fromRight;
  expect(barOpen!.left - minus!.right).toBeGreaterThan(1.5);
  expect(three!.left - barClose!.right).toBeGreaterThan(1.5);

  // Where there's no room at all, lines break only at the spaces: "|-3|",
  // "=" and "|3|". (Browsers never break before a "-", so it's the bar before
  // the 3 that would be left behind.)
  const lines = await example.evaluate((el) => {
    el.parentElement!.style.width = "0";
    return el.getClientRects().length;
  });
  expect(lines).toBe(3);
});

test("a number line runs left to right, each negative's minus on the right of its digits", async ({
  page,
}) => {
  // The demo's practice question, "a + b" with a from 1 to 9: its second
  // hint draws a on a line from -10 to 10 by twos, and its worked solution
  // draws the move from a to the sum.
  await page.goto(`${LESSON}/practice`);
  const round = ar.practice.round;
  const question = page.getByRole("heading", { level: 2 });
  await expect(question).toBeVisible();
  const [a = 0, b = 0] = [
    ...toWesternDigits((await question.textContent()) ?? "").matchAll(
      /-?[0-9]+/g,
    ),
  ].map((match) => Number(match[0]));

  await page.getByRole("button", { name: round.hint.ask }).click();
  await page.getByRole("button", { name: round.hint.another }).click();
  const line = page.getByRole("img", { name: /^خط الأعداد من سالب ١٠ إلى ١٠/ });
  await expect(line).toHaveAttribute("dir", "ltr");
  await expect(line).toHaveAttribute(
    "aria-label",
    `خط الأعداد من سالب ١٠ إلى ١٠، بين كل علامتين ٢. نقطة عند ${formatInteger(a)}.`,
  );

  // The ticks' numbers are the bottom row, from -10 on the left to 10 on
  // the right; a's number is also in a bubble above its point.
  const numbers = await line.locator("bdi").evaluateAll((elements) =>
    elements.map((el) => {
      const box = el.getBoundingClientRect();
      return {
        text: el.textContent ?? "",
        x: box.left + box.width / 2,
        bottom: Math.round(box.bottom),
      };
    }),
  );
  const lowest = Math.max(...numbers.map((n) => n.bottom));
  const ticks = numbers
    .filter((n) => n.bottom === lowest)
    .sort((p, q) => p.x - q.x);
  expect(ticks.map((t) => Number(toWesternDigits(t.text)))).toEqual([
    -10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10,
  ]);
  expect(numbers).toHaveLength(12);
  const bubble = numbers.find((n) => n.bottom < lowest);
  expect(bubble?.text).toBe(formatInteger(a));

  for (const negative of await line.locator("bdi", { hasText: /^-/ }).all()) {
    const [minus, ...digits] = await characterPositions(negative);
    for (const digit of digits) expect(minus).toBeGreaterThan(digit);
  }

  // It fits a phone's screen, and every number stays inside it.
  const box = await line.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expectNumbersInside(line);
  await expectNoSeriousA11yProblems(page);

  // Two wrong answers show the worked solution, with the move drawn from a
  // to the sum.
  const wrong = page
    .getByRole("group", { name: round.options })
    .getByRole("button")
    .filter({ hasNotText: new RegExp(`^${formatInteger(a + b)}$`) })
    .first();
  for (let i = 0; i < 2; i++) {
    await wrong.click();
    await page.getByRole("button", { name: round.check }).click();
  }
  const solution = page.getByRole("img", {
    name: `خط الأعداد من سالب ١٠ إلى ١٠، بين كل علامتين ٢. نقطة عند ${spoken(a)}. نقطة عند ${spoken(a + b)}. سهم من ${spoken(a)} إلى ${spoken(a + b)}، طوله ${units(-b)}.`,
  });
  await expect(solution).toBeVisible();
  await expectNumbersInside(solution);
});

/**
 * Checks that every number laid over a drawing (the ticks' numbers and the
 * bubbles) lies inside the drawing's box, as drawn on the phone's screen.
 */
async function expectNumbersInside(line: Locator): Promise<void> {
  const box = (await line.boundingBox())!;
  const numbers = await line.locator(":scope > span").evaluateAll((elements) =>
    elements.map((el) => {
      const { left, right } = el.getBoundingClientRect();
      return { left, right };
    }),
  );
  expect(numbers.length).toBeGreaterThan(0);
  for (const number of numbers) {
    expect(number.left).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(number.right).toBeLessThanOrEqual(box.x + box.width + 0.5);
  }
}

/** A number as the drawings' descriptions say it: "سالب ٤". */
function spoken(value: number): string {
  return value < 0
    ? `${ar.practice.numberLine.minus} ${formatInteger(-value)}`
    : formatInteger(value);
}

/** A length as the drawings' descriptions say it: "وحدتان", "٧ وحدات". */
function units(count: number): string {
  const form = arabicPluralForm(count);
  const word = ar.practice.numberLine.units[form];
  return form === "one" || form === "two"
    ? word
    : `${formatInteger(count)} ${word}`;
}
