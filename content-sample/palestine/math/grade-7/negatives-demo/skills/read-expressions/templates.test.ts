import { check, optionShowing, testTemplates } from "@/test/item-templates";

import templates, { addNegative } from "./templates";

testTemplates(templates, [
  check(addNegative, {
    // Walks the number line: from a, one step toward the negatives for each
    // unit of b. The right option is the one that shows where it stops.
    answer: (numbers) => {
      let position = numbers.a;
      for (let step = 0; step > numbers.b; step--) position -= 1;
      return optionShowing(addNegative, numbers, position);
    },
    examples: {
      "ignored-sign": [{ a: 4, b: -7 }],
      "wrong-sign": [{ a: 2, b: -5 }],
    },
  }),
]);
