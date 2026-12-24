import { check, testTemplates } from "@/test/item-templates";

import templates, { addNegative } from "./templates";

testTemplates(templates, [
  check(addNegative, {
    // Walks the number line: from a, one step toward the negatives for each
    // unit of b. The right option is the one whose calculation stops there.
    answer: ({ a, b }) => {
      let position = a;
      for (let step = 0; step > b; step--) position -= 1;
      const size = Math.abs(b);
      return [a - size, a + size, size - a].indexOf(position);
    },
    examples: {
      "ignored-sign": [{ a: 4, b: -7 }],
      "wrong-sign": [{ a: 2, b: -5 }],
    },
  }),
]);
