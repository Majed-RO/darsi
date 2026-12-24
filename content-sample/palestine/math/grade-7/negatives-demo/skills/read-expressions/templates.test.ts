import { expect } from "vitest";

import type { Numbers } from "@/domain/item";
import { check, optionExpressions, testTemplates } from "@/test/item-templates";

import templates, { addNegative } from "./templates";

/**
 * What each option says the result is, read from the calculation it ends
 * with, which must be a true one: "1 - 9 = -8" gives -8.
 */
function resultsShown(numbers: Numbers<"a" | "b">): number[] {
  return optionExpressions(addNegative, numbers).map((calculation) => {
    const match = /^(\d+) ([+-]) (\d+) = (-?\d+)$/.exec(calculation);
    if (!match) throw new Error(`Not a calculation: "${calculation}"`);
    const [, x, sign, y, result] = match;
    const calculated =
      sign === "+" ? Number(x) + Number(y) : Number(x) - Number(y);
    expect(Number(result), calculation).toBe(calculated);
    return calculated;
  });
}

testTemplates(templates, [
  check(addNegative, {
    // Walks the number line: from a, one step toward the negatives for each
    // unit of b. The right option is the one whose result is where it stops.
    answer: (numbers) => {
      let position = numbers.a;
      for (let step = 0; step > numbers.b; step--) position -= 1;
      return resultsShown(numbers).indexOf(position);
    },
    examples: {
      "ignored-sign": [{ a: 4, b: -7 }],
      "wrong-sign": [{ a: 2, b: -5 }],
    },
  }),
]);
