import { describe, expect, it } from "vitest";

import {
  type Attempt,
  attemptSchema,
  countsTowardMastery,
  isUnmatchedWrong,
} from "./attempt";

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
  answeredAt: "2026-12-11T10:00:00Z",
};

describe("attemptSchema", () => {
  it("accepts a complete attempt", () => {
    expect(attemptSchema.parse(attempt)).toEqual(attempt);
  });

  it.each([
    ["an ID that isn't a UUID", { id: "1" }],
    ["a third try", { tryNumber: 3 }],
    ["a third hint", { hintsBefore: 3 }],
    ["a level 4", { level: 4 }],
    ["a seed past 2³² − 1", { seed: 2 ** 32 }],
    ["a number that isn't whole", { numbers: { a: 1.5 } }],
    ["an empty answer", { answer: "" }],
    ["a time without its zone", { answeredAt: "2026-12-11T10:00:00" }],
    ["a content version of another form", { contentVersion: "XYZ" }],
    ["a field it doesn't know", { subjectId: "s1" }],
  ])("refuses %s", (_, change) => {
    expect(attemptSchema.safeParse({ ...attempt, ...change }).success).toBe(
      false,
    );
  });

  it("accepts a wrong answer that matched no misconception", () => {
    expect(
      attemptSchema.safeParse({ ...attempt, misconceptionId: null }).success,
    ).toBe(true);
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
  it("recognizes a wrong answer that matched no misconception", () => {
    expect(isUnmatchedWrong({ correct: false, misconceptionId: null })).toBe(
      true,
    );
    expect(
      isUnmatchedWrong({ correct: false, misconceptionId: "left-to-right" }),
    ).toBe(false);
    expect(isUnmatchedWrong({ correct: true, misconceptionId: null })).toBe(
      false,
    );
  });
});
