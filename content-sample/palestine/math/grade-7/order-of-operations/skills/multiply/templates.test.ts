import { check, testTemplates } from "@/test/item-templates";

import templates, { multiplyTwo } from "./templates";

testTemplates(templates, [
  check(multiplyTwo, {
    // Repeated addition, as the lesson explains it.
    answer: ({ a, b }) =>
      Array.from({ length: b }, () => a).reduce((sum, n) => sum + n, 0),
    examples: { "added-instead": [{ a: 6, b: 3 }] },
  }),
]);
