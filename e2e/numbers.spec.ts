import { expect, test, type Locator } from "@playwright/test";

// How the browser actually draws numbers (ADR 011). The markup is
// unit-tested; this checks the rendering, on the number line of the practice
// page, which runs left to right inside a right-to-left page.

/** The screen x of each character of an element's text, in logical order. */
function characterPositions(element: Locator): Promise<number[]> {
  return element.evaluate((el) => {
    const text = el.firstChild;
    if (!text) throw new Error("The number has no text");
    return Array.from({ length: text.textContent?.length ?? 0 }, (_, i) => {
      const range = document.createRange();
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      return range.getBoundingClientRect().left;
    });
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/practice");
});

test("a negative number is drawn ٥-, with the minus on the right, even on the left-to-right number line", async ({
  page,
}) => {
  const minusFive = page.locator("bdi").filter({ hasText: /^-٥$/ });
  await expect(minusFive).toHaveAttribute("dir", "rtl");

  const [minus, digit] = await characterPositions(minusFive);
  expect(minus).toBeGreaterThan(digit!);
});

test("the number line shows the numbers from negative five to five in Arabic-Indic digits, negatives on the left", async ({
  page,
}) => {
  const numbers = page.locator("main ol bdi");
  await expect(numbers).toHaveText([
    "-٥",
    "-٤",
    "-٣",
    "-٢",
    "-١",
    "٠",
    "١",
    "٢",
    "٣",
    "٤",
    "٥",
  ]);

  const lefts = await numbers.evaluateAll((elements) =>
    elements.map((el) => el.getBoundingClientRect().left),
  );
  expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
});
