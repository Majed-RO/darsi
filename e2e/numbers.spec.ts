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
// absolute values: its examples are "4 + -7 = -3", "-2 - 3 = -5",
// "6 - -5 = 11" and "|-3| = |3|", in reading order. Its text also writes
// letters and punctuation against expressions, as in «و`0 > -7`:», and one
// long expression, "(4 + -7) × 2 - |-3| + 10 ÷ 5 = -7".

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
  // -7 in the text, then two more in the comparisons and three in the long
  // expression, the examples' six, the quick check's -2 (its answer, -5,
  // stays hidden until asked for).
  await expect(negatives).toHaveCount(13);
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
        if (/\s/u.test(text) || text === joiner) continue;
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

  // Where there's no room at all, the line breaks only before the equals
  // sign: "|-3|" and "= |3|". (Browsers never break before a "-", so it's the
  // bar before the 3 that would be left behind.)
  const lines = await example.evaluate((el, joiner) => {
    el.parentElement!.style.width = "0";
    // Each character's line, by its height on the screen; a line's
    // characters in reading order.
    const rows: { middle: number; text: string }[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (let i = 0; i < node.textContent!.length; i++) {
        const text = node.textContent![i]!;
        if (/\s/u.test(text) || text === joiner) continue;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const { top, bottom } = range.getBoundingClientRect();
        const middle = (top + bottom) / 2;
        const row = rows.find((r) => Math.abs(r.middle - middle) < 8);
        if (row) row.text += text;
        else rows.push({ middle, text });
      }
    }
    return rows.sort((p, q) => p.middle - q.middle).map((row) => row.text);
  }, WORD_JOINER);
  expect(lines).toEqual(["|-٣|", "=|٣|"]);
});

test("an expression that fits its line stays on one line, a longer one breaks only before a relation sign, and neither leaves the text written against it", async ({
  page,
}) => {
  // So «و٠ > ٧-:» moves to the next line whole, and no line ends with "٩ +".
  // A part too wide for its line may still wrap (next test).
  const { breaks } = await layoutAtEveryWidth(page);
  expect(breaks).toEqual([]);
});

test("a part too wide for its line wraps before one of its signs, inside its paragraph", async ({
  page,
}) => {
  const { outside, wrapped } = await layoutAtEveryWidth(page);
  // The long expression's first part is wider than the narrowest lines.
  expect(wrapped).toBeGreaterThan(0);
  expect(outside).toEqual([]);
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
  // to the sum. The option that adds, as if b were positive, is wrong.
  const wrong = page
    .getByRole("group", { name: round.options })
    .getByRole("button")
    .filter({ hasText: "نجمع" });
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

/** The narrowest width the lesson's paragraphs are drawn at, in pixels. */
const NARROWEST = 100;

/**
 * Draws each of the lesson's paragraphs and list items that has an
 * expression at every width from its own down to NARROWEST, two pixels at a
 * time, and reports in words every line break that isn't allowed: one not at
 * a space; one inside an expression that fits its line; one inside a longer
 * expression but not before a relation sign, unless the part it's in is
 * wider than the line, where it must still come before a sign. It also
 * reports every character drawn outside its paragraph, and counts the
 * breaks inside parts too wide for their line.
 */
async function layoutAtEveryWidth(
  page: Page,
): Promise<{ breaks: string[]; outside: string[]; wrapped: number }> {
  return page.getByRole("main").evaluate(
    (main, { narrowest, joiner }) => {
      const relations = ["=", "<", ">"];
      const signs = ["+", "−", "×", "÷", ...relations];
      const breaks: string[] = [];
      const outside: string[] = [];
      let wrapped = 0;
      // An expression is an outermost <bdi>; NumberText's are inside it.
      const expressions = [...main.querySelectorAll("bdi")].filter(
        (bdi) => !bdi.parentElement!.closest("bdi") && bdi.checkVisibility(),
      );
      const blockOf = (element: Element) => {
        let block = element.parentElement!;
        while (getComputedStyle(block).display === "inline") {
          block = block.parentElement!;
        }
        return block;
      };
      for (const block of new Set(expressions.map(blockOf))) {
        const style = getComputedStyle(block);
        const sameLine = parseFloat(style.fontSize) * 0.6;
        const said = (block.textContent ?? "").trim();
        const full = Math.floor(block.getBoundingClientRect().width);
        // Each expression's and part's width on one line, with room to spare.
        block.style.width = "10000px";
        const natural = new Map(
          [...block.querySelectorAll(".inline-block")].map((box) => [
            box,
            box.getBoundingClientRect().width,
          ]),
        );
        for (let width = full; width >= narrowest; width -= 2) {
          block.style.width = `${width}px`;
          const box = block.getBoundingClientRect();
          const left = box.left + parseFloat(style.paddingLeft);
          const right = box.right - parseFloat(style.paddingRight);
          // The block's characters in reading order, each with its box, its
          // expression and part, and whether a space comes before it.
          type Glyph = {
            text: string;
            box: DOMRect;
            expression: Element | undefined;
            part: Element | null;
            spaced: boolean;
          };
          const glyphs: Glyph[] = [];
          let spaced = false;
          const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const element = node.parentElement!;
            const expression = expressions.find((e) => e.contains(element));
            const part = element.closest("span.inline-block");
            for (let i = 0; i < node.textContent!.length; i++) {
              const text = node.textContent![i]!;
              if (/\s/u.test(text)) spaced = true;
              if (/\s/u.test(text) || text === joiner) continue;
              const range = document.createRange();
              range.setStart(node, i);
              range.setEnd(node, i + 1);
              const box = range.getBoundingClientRect();
              if (box.width === 0) continue;
              glyphs.push({ text, box, expression, part, spaced });
              spaced = false;
            }
          }
          /** Whether a box drawn on one line is no wider than a line. */
          const fits = (box: Element | null | undefined) =>
            !box || (natural.get(box) ?? 0) <= right - left + 0.5;
          /** What a line break before `glyph` is, if it's not allowed. */
          const breakBefore = (glyph: Glyph, before: Glyph) => {
            if (!glyph.spaced) return "not at a space";
            if (!glyph.expression || glyph.expression !== before.expression) {
              return undefined;
            }
            if (fits(glyph.expression)) {
              return "inside an expression that fits its line";
            }
            if (!glyph.part || glyph.part !== before.part) {
              return relations.includes(glyph.text)
                ? undefined
                : "not before a relation sign";
            }
            if (fits(glyph.part)) return "inside a part that fits its line";
            return signs.includes(glyph.text)
              ? "wrapped"
              : "inside a part, not before a sign";
          };
          const middle = ({ box }: Glyph) => (box.top + box.bottom) / 2;
          for (const [i, glyph] of glyphs.entries()) {
            if (glyph.box.left < left - 0.5 || glyph.box.right > right + 0.5) {
              outside.push(`${width} px: «${glyph.text}» in «${said}»`);
            }
            const before = glyphs[i - 1];
            if (!before) continue;
            if (Math.abs(middle(glyph) - middle(before)) < sameLine) continue;
            const kind = breakBefore(glyph, before);
            if (kind === "wrapped") wrapped++;
            else if (kind) {
              breaks.push(
                `${kind}, ${width} px: «${before.text}» | «${glyph.text}» in «${said}»`,
              );
            }
          }
        }
        block.style.width = "";
      }
      return {
        breaks: breaks.slice(0, 20),
        outside: outside.slice(0, 20),
        wrapped,
      };
    },
    { narrowest: NARROWEST, joiner: WORD_JOINER },
  );
}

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
