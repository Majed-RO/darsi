import { expect, type Locator, type Page, test } from "@playwright/test";

import { SUBTRACTION_SIGN } from "@/ui/math-text";

import { storeStudent } from "./helpers/offline";

// How the browser actually draws numbers and expressions (ADR 011). The
// markup is unit-tested; this measures the rendering, in the sample's draft
// demo lesson, whose expressions have negative numbers and subtraction:
// "4 + -7 = -3", "-2 - 3 = -5" and "6 - -5 = 11", in reading order.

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
  await expect(examples(page)).toHaveCount(3);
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
  // -7 in the text, the examples' five, the quick check's -2 (its answer,
  // -5, stays hidden until asked for).
  await expect(negatives).toHaveCount(7);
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
