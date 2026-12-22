import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { DIDNT_KNOW, encodeAnswer } from "./answer.ts";
import type { Attempt } from "./attempt.ts";
import {
  checkAnswer,
  generateItem,
  type ItemTemplate,
  type SkillTemplates,
} from "./item.ts";
import { attemptFor } from "./practice-round.ts";
import { recheckAttempt } from "./recheck.ts";
import { MAX_SEED } from "./rng.ts";

const addThenMultiply = {
  id: "add-then-multiply",
  version: 2,
  level: 1,
  reviewed: true,
  kind: "number",
  ranges: { a: [2, 9], b: [2, 9], c: [2, 9] },
  generate: (random) => ({
    a: random.int(2, 9),
    b: random.int(2, 9),
    c: random.int(2, 9),
  }),
  answerOf: ({ a, b, c }) => a + b * c,
  question: "ما ناتج `{a} + {b} × {c}`؟",
  misconceptions: [
    {
      id: "left-to-right",
      answerOf: ({ a, b, c }) => (a + b) * c,
      message: "يبدو أنك جمعت أولًا.",
    },
    {
      id: "added-instead",
      answerOf: ({ a, b, c }) => a + b + c,
      message: "هل ضربت `{b} × {c}`؟",
    },
  ],
  hints: ["أي العمليتين نبدأ بها؟", "اضرب `{b} × {c}` أولًا."],
  solution: ["نضرب أولًا.", "ثم نجمع: `{answer}`."],
} satisfies ItemTemplate<"a" | "b" | "c">;

const PLACE = {
  curriculum: "palestine",
  subject: "math",
  grade: 7,
  unit: "order-of-operations",
  skill: "multiply-first",
};

const SKILLS: SkillTemplates[] = [{ ...PLACE, templates: [addThenMultiply] }];

/** The attempt the phone saves when the student answers `answer`. */
function answered(seed: number, answer: number): Attempt {
  const item = generateItem(addThenMultiply, seed);
  return attemptFor({
    id: "8d4c1f5e-1a2b-4c3d-9e8f-0a1b2c3d4e5f",
    studentId: "student",
    kind: "practice",
    skill: PLACE,
    contentVersion: "0123456789abcdef",
    item,
    itemKey: "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
    tryNumber: 1,
    hintsBefore: 0,
    answer,
    checked: checkAnswer(addThenMultiply, item.numbers, answer),
    answeredAt: "2026-12-16T18:00:00.000Z",
  });
}

const SEED = 42;
const numbers = generateItem(addThenMultiply, SEED).numbers as {
  a: number;
  b: number;
  c: number;
};
const right = numbers.a + numbers.b * numbers.c;
const leftToRight = (numbers.a + numbers.b) * numbers.c;

describe("recheckAttempt", () => {
  it("agrees with the phone on a right answer and on a misconception", () => {
    expect(recheckAttempt(answered(SEED, right), SKILLS)).toEqual({
      serverCorrect: true,
    });
    expect(recheckAttempt(answered(SEED, leftToRight), SKILLS)).toEqual({
      serverCorrect: false,
    });
  });

  it("agrees with the phone on every item and answer it could save", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: MAX_SEED }),
        fc.integer({ min: -200, max: 200 }),
        (seed, answer) => {
          expect(recheckAttempt(answered(seed, answer), SKILLS).problem).toBe(
            undefined,
          );
        },
      ),
    );
  });

  it("flags a verdict or a misconception that isn't the server's, with the server's verdict", () => {
    expect(
      recheckAttempt({ ...answered(SEED, right + 1), correct: true }, SKILLS),
    ).toEqual({ serverCorrect: false, problem: "different-verdict" });
    expect(
      recheckAttempt(
        { ...answered(SEED, leftToRight), misconceptionId: "added-instead" },
        SKILLS,
      ),
    ).toEqual({ serverCorrect: false, problem: "different-verdict" });
    expect(
      recheckAttempt(
        {
          ...answered(SEED, right + 1),
          ambiguousMisconceptionIds: ["left-to-right", "added-instead"],
        },
        SKILLS,
      ),
    ).toEqual({ serverCorrect: false, problem: "different-verdict" });
  });

  it("agrees that a student who didn't know isn't right, and flags any other verdict", () => {
    const didntKnow: Attempt = {
      ...answered(SEED, right + 1),
      kind: "diagnostic",
      answer: DIDNT_KNOW,
    };
    expect(recheckAttempt(didntKnow, SKILLS)).toEqual({ serverCorrect: false });
    expect(recheckAttempt({ ...didntKnow, correct: true }, SKILLS)).toEqual({
      serverCorrect: false,
      problem: "different-verdict",
    });
  });

  it("can't check a template it doesn't have, or another version of it", () => {
    const attempt = answered(SEED, right);
    for (const unknown of [
      { ...attempt, templateId: "other" },
      { ...attempt, skill: "other" },
      { ...attempt, unit: "other" },
      { ...attempt, grade: 8 },
      { ...attempt, subject: "science" },
      { ...attempt, curriculum: "other" },
    ]) {
      expect(recheckAttempt(unknown, SKILLS)).toEqual({
        serverCorrect: null,
        problem: "unknown-template",
      });
    }
    expect(recheckAttempt({ ...attempt, templateVersion: 1 }, SKILLS)).toEqual({
      serverCorrect: null,
      problem: "other-version",
    });
  });

  it("can't check an item the server makes differently", () => {
    const attempt = answered(SEED, right);
    for (const different of [
      { ...attempt, numbers: { ...numbers, a: numbers.a + 1 } },
      { ...attempt, numbers: { a: numbers.a, b: numbers.b } },
      { ...attempt, numbers: { ...numbers, d: 1 } },
      { ...attempt, level: 2 as const },
    ]) {
      expect(recheckAttempt(different, SKILLS)).toEqual({
        serverCorrect: null,
        problem: "different-item",
      });
    }
  });

  it("can't check an item its template fails to make", () => {
    const broken = {
      ...addThenMultiply,
      // Out of its declared range for some seeds.
      generate: (random: { int(min: number, max: number): number }) => ({
        a: random.int(2, 99),
        b: 2,
        c: 2,
      }),
    } satisfies ItemTemplate<"a" | "b" | "c">;
    const skills = [{ ...PLACE, templates: [broken] }];
    const failing = Array.from({ length: 50 }, (_, seed) => seed).find(
      (seed) => {
        try {
          generateItem(broken, seed);
          return false;
        } catch {
          return true;
        }
      },
    );
    expect(failing).toBeDefined();
    expect(
      recheckAttempt({ ...answered(SEED, right), seed: failing! }, skills),
    ).toEqual({ serverCorrect: null, problem: "different-item" });
  });

  it("can't check an answer the template's kind doesn't take", () => {
    for (const answer of [
      "seven",
      "07",
      "-0",
      "1.5",
      encodeAnswer("compare", "<"),
    ]) {
      expect(
        recheckAttempt({ ...answered(SEED, right), answer }, SKILLS),
      ).toEqual({ serverCorrect: null, problem: "unreadable-answer" });
    }
  });
});
