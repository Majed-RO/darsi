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
// misconception, so no other misconception may give the same answer there.
// The tests also report how often two misconceptions give the same wrong
// answer, which attributes it to neither: a template where that's frequent
// needs other numbers. The tests run on whichever content root they're in:
// the sample in this repo's CI, the real content in its own repo's CI.

import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { Answer } from "@/domain/answer";
import type { Line, MathToken } from "@/domain/content";
import {
  checkAnswer,
  collidingMisconceptions,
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
            expect(
              checkAnswer(template, numbers, wrong as Answer),
              `on the example ${JSON.stringify(numbers)}, another misconception gives the same answer`,
            ).toEqual({ correct: false, misconception: { id } });
          }
        });
      }

      if (misconceptions.length > 1) {
        it(`reports how often its misconceptions give the same wrong answer, over ${runs} seeds`, () => {
          const report = collisionReport(template, runs);
          // Printed only when there's something to see.
          if (report.length > 0) {
            console.info(
              `${template.id}: misconceptions that give the same wrong answer, so it's attributed to none:\n${report.join("\n")}`,
            );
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

      if (template.kind === "choice") {
        it("gives no hint that shows the right option, on the examples", () => {
          for (const numbers of Object.values(examples).flat()) {
            const option = template.options[answer(numbers) as number] ?? "";
            const right = itemText(template, numbers, option);
            for (const hint of template.hints) {
              expect(
                shows(itemText(template, numbers, hint), right),
                `a hint shows the right option for ${JSON.stringify(numbers)}`,
              ).toBe(false);
            }
          }
        });
      }
    });
  }
}

/**
 * How often a template's misconceptions give the same wrong answer, over the
 * items of the seeds 0 to `runs` − 1: a line for each group that does, or
 * none.
 */
export function collisionReport(
  template: ItemTemplate,
  runs: number,
): string[] {
  const counts = new Map<string, number>();
  for (let seed = 0; seed < runs; seed++) {
    const { numbers } = generateItem(template, seed);
    for (const ids of collidingMisconceptions(template, numbers)) {
      const names = ids.map((id) => `"${id}"`);
      const group = `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
      counts.set(group, (counts.get(group) ?? 0) + 1);
    }
  }
  return [...counts].map(
    ([group, count]) =>
      `  ${group}: ${count} of ${runs} items (${((count / runs) * 100).toFixed(1)}%)`,
  );
}

/**
 * Whether a line shows an option: all of the option's math, each piece as an
 * unbroken run of the line's math, or, for an option without math, its text.
 */
function shows(line: Line, option: Line): boolean {
  const keys = (tokens: readonly MathToken[]) =>
    tokens.map((token) => JSON.stringify(token));
  const pieces = mathIn(option).map(keys);
  if (pieces.length === 0) return textIn(line).includes(textIn(option));
  const shown = mathIn(line).map(keys);
  return pieces.every((piece) =>
    shown.some((math) =>
      math.some((_, start) =>
        piece.every((token, i) => math[start + i] === token),
      ),
    ),
  );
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

/** A line's pieces, bold ones included. */
function partsOf(line: Line) {
  return line.flatMap((inline) =>
    inline.type === "strong" ? inline.children : [inline],
  );
}

/** Every piece of math a line shows, as its tokens. */
function mathIn(line: Line): MathToken[][] {
  return partsOf(line).flatMap((part) =>
    part.type === "math" ? [part.tokens] : [],
  );
}

/** A line's words, without its math. */
function textIn(line: Line): string {
  return partsOf(line)
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("");
}

/** Every number a line shows. */
function numbersIn(line: Line): number[] {
  return mathIn(line)
    .flat()
    .flatMap((token) => (token.type === "number" ? [token.value] : []));
}
