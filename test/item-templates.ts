// The property tests every item template has (ADR 007). Each skill's
// `templates.ts` sits beside a `templates.test.ts` that calls `testTemplates`
// with one `check` per template, so a template can't go untested:
//
//   testTemplates(templates, [
//     check(addThenMultiply, {
//       answer: ({ a, b, c }) => a + b * c,
//       examples: { "left-to-right": [{ a: 2, b: 3, c: 4 }] },
//     }),
//   ]);
//
// `answer` is the test's own calculation, written apart from the template's,
// and compared with it over thousands of seeds. `examples` gives items on
// which each misconception's wrong answer must be recognized as that
// misconception. The tests run on whichever content root they're in: the
// sample in this repo's CI, the real content in its own repo's CI.

import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { Answer } from "@/domain/answer";
import type { Line } from "@/domain/content";
import {
  checkAnswer,
  generateItem,
  type ItemTemplate,
  itemProblems,
  itemTemplateSchema,
  itemText,
  type Numbers,
} from "@/domain/item";
import { MAX_SEED } from "@/domain/rng";

/** How many seeds each template is tried with. */
export const TEMPLATE_RUNS = 2000;

export type TemplateCheck = {
  template: ItemTemplate;
  answer: (numbers: Numbers) => Answer;
  examples: Readonly<Record<string, readonly Numbers[]>>;
};

/** One template's check, typed by the names of its numbers. */
export function check<Name extends string>(
  template: ItemTemplate<Name>,
  checks: {
    /** The answer, calculated by the test apart from the template. */
    answer: (numbers: Numbers<Name>) => Answer;
    /** Items on which each misconception, by ID, must be recognized. */
    examples: Readonly<Record<string, readonly Numbers<Name>[]>>;
  },
): TemplateCheck {
  return { template, ...checks } as TemplateCheck;
}

/** Defines the tests of a skill's templates: one `check` for each. */
export function testTemplates(
  templates: readonly ItemTemplate[],
  checks: readonly TemplateCheck[],
  { runs = TEMPLATE_RUNS } = {},
): void {
  describe("the skill's templates", () => {
    it("each have exactly one check", () => {
      const checked = checks.map((c) => c.template.id);
      expect([...checked].sort()).toEqual(templates.map((t) => t.id).sort());
      for (const c of checks) expect(templates).toContain(c.template);
    });
  });

  for (const { template, answer, examples } of checks) {
    describe(`template ${template.id}`, () => {
      it("matches the template schema", () => {
        const parsed = itemTemplateSchema.safeParse(template);
        expect(parsed.error?.issues ?? []).toEqual([]);
      });

      it(`makes sound items with the test's answer, over ${runs} seeds`, () => {
        fc.assert(
          fc.property(fc.integer({ min: 0, max: MAX_SEED }), (seed) => {
            expect(itemProblems(template, seed)).toEqual([]);
            const { numbers } = generateItem(template, seed);
            expect(template.answerOf(numbers)).toBe(answer(numbers));
          }),
          { numRuns: runs },
        );
      });

      const misconceptions = template.misconceptions.map((m) => m.id);

      it("has examples for each misconception, and only for them", () => {
        expect(Object.keys(examples).sort()).toEqual(
          [...misconceptions].sort(),
        );
        for (const id of misconceptions)
          expect(examples[id]?.length).toBeGreaterThan(0);
      });

      for (const id of misconceptions) {
        it(`recognizes the misconception ${id} on its examples`, () => {
          const misconception = template.misconceptions.find(
            (m) => m.id === id,
          );
          for (const numbers of examples[id] ?? []) {
            expectInRanges(template, numbers);
            const right = answer(numbers);
            const wrong = misconception?.answerOf(numbers as never);
            expect(
              wrong,
              `the example ${JSON.stringify(numbers)} gives the right answer`,
            ).not.toBe(right);
            expect(checkAnswer(template, numbers, wrong as Answer)).toEqual({
              correct: false,
              misconception: {
                id,
                ...(misconception?.review && { review: misconception.review }),
              },
            });
          }
        });
      }

      if (template.kind === "number") {
        it("gives no hint that shows the answer, on the examples", () => {
          for (const numbers of Object.values(examples).flat()) {
            const right = answer(numbers);
            for (const hint of template.hints) {
              const shown = numbersIn(itemText(template, numbers, hint));
              expect(
                shown,
                `a hint shows ${String(right)} for ${JSON.stringify(numbers)}`,
              ).not.toContain(right);
            }
          }
        });
      }
    });
  }
}

/**
 * For a choice: the position of the option that shows `value` alone, so a test
 * can work out the value itself and find the option that shows it. -1 if
 * none does.
 */
export function optionShowing(
  template: ItemTemplate,
  numbers: Numbers,
  value: number,
): number {
  const shows = (line: Line) => {
    const [only, ...rest] = line;
    return (
      rest.length === 0 &&
      only?.type === "math" &&
      only.tokens.length === 1 &&
      only.tokens[0]?.type === "number" &&
      only.tokens[0].value === value
    );
  };
  return (template.options ?? []).findIndex((text) =>
    shows(itemText(template, numbers, text)),
  );
}

function expectInRanges(template: ItemTemplate, numbers: Numbers): void {
  expect(Object.keys(numbers).sort()).toEqual(
    Object.keys(template.ranges).sort(),
  );
  for (const [name, [min, max]] of Object.entries(template.ranges)) {
    expect(numbers[name], `"${name}" in an example`).toBeGreaterThanOrEqual(
      min,
    );
    expect(numbers[name], `"${name}" in an example`).toBeLessThanOrEqual(max);
  }
}

/** Every number a line shows. */
function numbersIn(line: Line): number[] {
  return line.flatMap((inline) => {
    const parts = inline.type === "strong" ? inline.children : [inline];
    return parts.flatMap((part) =>
      part.type === "math"
        ? part.tokens.flatMap((token) =>
            token.type === "number" ? [token.value] : [],
          )
        : [],
    );
  });
}
