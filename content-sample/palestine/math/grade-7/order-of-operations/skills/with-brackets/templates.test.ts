import { check, testTemplates } from "@/test/item-templates";

import templates, { bracketsFirst } from "./templates";

testTemplates(templates, [
  check(bracketsFirst, {
    // Multiplying out the brackets: (a + b) × c = a × c + b × c.
    answer: ({ a, b, c }) => a * c + b * c,
    examples: { "ignored-brackets": [{ a: 2, b: 3, c: 4 }] },
  }),
]);
