import { check, testTemplates } from "@/test/item-templates";

import templates, { addThenMultiply, subtractMultiplyAdd } from "./templates";

testTemplates(templates, [
  check(addThenMultiply, {
    answer: ({ a, b, c }) => {
      const product = b * c;
      return product + a;
    },
    examples: {
      "left-to-right": [{ a: 2, b: 3, c: 4 }],
      // Not b = c = 2, where adding and multiplying them agree.
      "added-instead": [{ a: 5, b: 3, c: 4 }],
    },
  }),
  check(subtractMultiplyAdd, {
    answer: ({ a, b, c, d }) => {
      const product = b * c;
      const afterSubtracting = a - product;
      return afterSubtracting + d;
    },
    examples: {
      "left-to-right": [{ a: 12, b: 2, c: 3, d: 4 }],
      "added-before-subtracting": [{ a: 20, b: 3, c: 4, d: 5 }],
    },
  }),
]);
