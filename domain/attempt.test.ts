import { describe, expect, it } from "vitest";

import { DIDNT_KNOW } from "./answer";
import {
  type Attempt,
  attemptSchema,
  countsTowardMastery,
  isPractice,
  isUnmatchedWrong,
  MAX_ANSWER_LENGTH,
} from "./attempt";
import {
  MAX_ITEM_NUMBERS,
  MAX_NUMBER_NAME_LENGTH,
  MAX_TEMPLATE_MISCONCEPTIONS,
} from "./item";

const attempt: Attempt = {
  id: "0b6f1c1e-3a7d-4c55-9f0e-2d8a4b6c7e91",
  studentId: "student-1",
  kind: "practice",
  curriculum: "palestine",
  subject: "math",
  grade: 7,
  unit: "order-of-operations",
  contentVersion: "0123456789abcdef",
  skill: "without-brackets",
  templateId: "add-then-multiply",
  templateVersion: 1,
  level: 1,
  seed: 42,
  numbers: { a: 2, b: 3, c: 4 },
  itemKey: "7d4e2a90-1b3c-4f5d-8e6a-9c0b1d2e3f40",
  tryNumber: 1,
  hintsBefore: 0,
  answer: "20",
  correct: false,
  misconceptionId: "left-to-right",
  ambiguousMisconceptionIds: [],
  answeredAt: "2026-12-11T10:00:00Z",
};

describe("attemptSchema", () => {
  it("accepts a complete attempt", () => {
    expect(attemptSchema.parse(attempt)).toEqual(attempt);
  });

  it.each(["suggested-review", "review"])("accepts the kind %s", (kind) => {
    expect(attemptSchema.safeParse({ ...attempt, kind }).success).toBe(true);
  });

  it("reads an answer saved before the ambiguous list existed as not ambiguous", () => {
    const older: Partial<Attempt> = { ...attempt };
    delete older.ambiguousMisconceptionIds;
    expect(attemptSchema.parse(older)).toEqual(attempt);
  });

  const both = ["left-to-right", "added-instead"];

  it("accepts a wrong answer attributed to none of the misconceptions it matched", () => {
    const ambiguous = {
      ...attempt,
      misconceptionId: null,
      ambiguousMisconceptionIds: both,
    };
    expect(attemptSchema.safeParse(ambiguous).success).toBe(true);
  });

  it.each([
    [
      "a right answer",
      { correct: true, misconceptionId: null, ambiguousMisconceptionIds: both },
    ],
    [
      "an answer attributed to a misconception",
      { ambiguousMisconceptionIds: both },
    ],
    [
      "a single entry",
      { misconceptionId: null, ambiguousMisconceptionIds: ["left-to-right"] },
    ],
  ])("refuses an ambiguous list on %s", (_, change) => {
    expect(attemptSchema.safeParse({ ...attempt, ...change }).success).toBe(
      false,
    );
  });

  it.each([
    ["an ID that isn't a UUID", { id: "1" }],
    ["a third try", { tryNumber: 3 }],
    ["a third hint", { hintsBefore: 3 }],
    ["a level 4", { level: 4 }],
    ["a seed past 2³² − 1", { seed: 2 ** 32 }],
    ["a number that isn't whole", { numbers: { a: 1.5 } }],
    ["an empty answer", { answer: "" }],
    ["a NUL character in the answer", { answer: "1\0" }],
    ["a NUL character in a number's name", { numbers: { "a\0": 1 } }],
    ["a template version past a 4-byte integer", { templateVersion: 2 ** 31 }],
    // Far beyond what the app records, so a page of attempts stays small.
    ["an answer too long", { answer: "1".repeat(MAX_ANSWER_LENGTH + 1) }],
    [
      "too many numbers",
      {
        numbers: Object.fromEntries(
          Array.from({ length: MAX_ITEM_NUMBERS + 1 }, (_, i) => [`n${i}`, i]),
        ),
      },
    ],
    [
      "a number's name too long",
      { numbers: { ["a".repeat(MAX_NUMBER_NAME_LENGTH + 1)]: 1 } },
    ],
    [
      "too many misconceptions in the ambiguous list",
      {
        correct: false,
        misconceptionId: null,
        ambiguousMisconceptionIds: Array.from(
          { length: MAX_TEMPLATE_MISCONCEPTIONS + 1 },
          (_, i) => `misconception-${i}`,
        ),
      },
    ],
    ["a student ID too long", { studentId: "s".repeat(65) }],
    ["a time without its zone", { answeredAt: "2026-12-11T10:00:00" }],
    ["a content version of another form", { contentVersion: "XYZ" }],
    ["a field it doesn't know", { subjectId: "s1" }],
  ])("refuses %s", (_, change) => {
    expect(attemptSchema.safeParse({ ...attempt, ...change }).success).toBe(
      false,
    );
  });

  it("accepts the longest answer the app records", () => {
    const answer = String(Number.MIN_SAFE_INTEGER);
    expect(attemptSchema.safeParse({ ...attempt, answer }).success).toBe(true);
  });

  it("accepts a wrong answer that matched no misconception", () => {
    expect(
      attemptSchema.safeParse({ ...attempt, misconceptionId: null }).success,
    ).toBe(true);
  });

  const didntKnow: Attempt = {
    ...attempt,
    kind: "diagnostic",
    answer: DIDNT_KNOW,
    misconceptionId: null,
  };

  it("accepts a student who didn't know, in the diagnostic", () => {
    expect(attemptSchema.parse(didntKnow)).toEqual(didntKnow);
  });

  it.each<[string, Partial<Attempt>]>([
    ["in practice", { kind: "practice" }],
    ["as a right answer", { correct: true }],
    ["with a misconception", { misconceptionId: "left-to-right" }],
    ["with an ambiguous list", { ambiguousMisconceptionIds: both }],
  ])("refuses a student who didn't know %s", (_, change) => {
    expect(attemptSchema.safeParse({ ...didntKnow, ...change }).success).toBe(
      false,
    );
  });
});

describe("countsTowardMastery", () => {
  it("counts only a first try without a hint", () => {
    expect(countsTowardMastery({ tryNumber: 1, hintsBefore: 0 })).toBe(true);
    expect(countsTowardMastery({ tryNumber: 2, hintsBefore: 0 })).toBe(false);
    expect(countsTowardMastery({ tryNumber: 1, hintsBefore: 1 })).toBe(false);
  });
});

describe("isUnmatchedWrong", () => {
  const unmatched = {
    answer: "15",
    correct: false,
    misconceptionId: null,
    ambiguousMisconceptionIds: [],
  };

  it("recognizes a wrong answer that matched no misconception", () => {
    expect(isUnmatchedWrong(unmatched)).toBe(true);
    expect(
      isUnmatchedWrong({ ...unmatched, misconceptionId: "left-to-right" }),
    ).toBe(false);
    expect(isUnmatchedWrong({ ...unmatched, correct: true })).toBe(false);
  });

  it("doesn't count an answer two misconceptions give as unmatched", () => {
    expect(
      isUnmatchedWrong({
        ...unmatched,
        ambiguousMisconceptionIds: ["left-to-right", "added-instead"],
      }),
    ).toBe(false);
  });

  it("doesn't count a student who didn't know, who gave no answer to match", () => {
    expect(isUnmatchedWrong({ ...unmatched, answer: DIDNT_KNOW })).toBe(false);
  });
});

describe("isPractice", () => {
  it("counts every kind but the diagnostic's as practice", () => {
    expect(isPractice({ kind: "practice" })).toBe(true);
    expect(isPractice({ kind: "suggested-review" })).toBe(true);
    expect(isPractice({ kind: "review" })).toBe(true);
    expect(isPractice({ kind: "diagnostic" })).toBe(false);
  });
});
