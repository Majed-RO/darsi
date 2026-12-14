import { describe, expect, it } from "vitest";

import type { ItemTemplate } from "@/domain/item";

import { collisionReport } from "./item-templates";

/** A template whose misconceptions give the answers listed, by ID. */
const withMisconceptions = (
  answers: Record<string, (a: number) => number>,
): ItemTemplate<"a"> => ({
  id: "next",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "number",
  ranges: { a: [1, 9] },
  generate: (random) => ({ a: random.int(1, 9) }),
  answerOf: ({ a }) => a + 1,
  question: "ما العدد الذي يلي `{a}`؟",
  misconceptions: Object.entries(answers).map(([id, answerOf]) => ({
    id,
    answerOf: ({ a }) => answerOf(a),
    message: "انتبه.",
  })),
  hints: ["عُدّ إلى الأمام.", "أضف واحدًا."],
  solution: ["`{a} + 1 = {answer}`"],
});

describe("collisionReport", () => {
  it("says nothing when the misconceptions never give the same wrong answer", () => {
    const apart = withMisconceptions({ same: (a) => a, before: (a) => a - 1 });
    expect(collisionReport(apart, 50)).toEqual([]);
  });

  it("counts the items where they do, with their share", () => {
    const always = withMisconceptions({ same: (a) => a, again: (a) => a });
    expect(collisionReport(always, 40)).toEqual([
      '  "same" and "again": 40 of 40 items (100.0%)',
    ]);
  });

  it("names every misconception of a group, and counts only its items", () => {
    // All three agree only when a is 1; otherwise each gives its own.
    const sometimes = withMisconceptions({
      same: (a) => a,
      square: (a) => a * a,
      cube: (a) => a * a * a,
    });
    const [line, ...rest] = collisionReport(sometimes, 200);
    expect(rest).toEqual([]);
    expect(line).toMatch(
      /^ {2}"same", "square" and "cube": \d+ of 200 items \(\d+\.\d%\)$/,
    );
  });
});
