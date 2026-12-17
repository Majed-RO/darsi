import { describe, expect, it } from "vitest";

import { type Attempt, MAX_ANSWER_LENGTH } from "./attempt.ts";
import { ID_MAX_LENGTH } from "./content.ts";
import {
  MAX_ITEM_NUMBERS,
  MAX_NUMBER_NAME_LENGTH,
  MAX_TEMPLATE_MISCONCEPTIONS,
} from "./item.ts";
import {
  FIRST_SYNC_VERSION,
  firstPullPosition,
  MAX_SYNC_BATCH,
  PULL_OVERLAP_MS,
  PULL_PAGE_SIZE,
  SYNC_VERSION,
  syncRequestSchema,
  syncResponseSchema,
} from "./sync.ts";

const ATTEMPT: Attempt = {
  id: "8d4c1f5e-1a2b-4c3d-9e8f-0a1b2c3d4e5f",
  studentId: "student",
  kind: "practice",
  curriculum: "palestine",
  subject: "math",
  grade: 7,
  unit: "order-of-operations",
  contentVersion: "0123456789abcdef",
  skill: "multiply",
  templateId: "multiply-two",
  templateVersion: 1,
  level: 1,
  seed: 7,
  numbers: { a: 2, b: 3 },
  itemKey: "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
  tryNumber: 1,
  hintsBefore: 0,
  answer: "6",
  correct: true,
  misconceptionId: null,
  ambiguousMisconceptionIds: [],
  answeredAt: "2026-12-17T09:00:00.000Z",
};

const POSITION = { receivedAt: "2026-12-17T09:05:00.000Z", id: ATTEMPT.id };

describe("firstPullPosition", () => {
  it("starts a few minutes before the newest answer the phone has", () => {
    expect(firstPullPosition("2026-12-17T09:05:00.000Z")).toEqual({
      receivedAt: new Date(
        Date.parse("2026-12-17T09:05:00.000Z") - PULL_OVERLAP_MS,
      ).toISOString(),
      id: "",
    });
    expect(firstPullPosition("2026-12-17T09:05:00.000Z")?.receivedAt).toBe(
      "2026-12-17T09:00:00.000Z",
    );
  });

  it("starts from the first answer when the phone has none, or can't read its time", () => {
    expect(firstPullPosition(undefined)).toBeNull();
    expect(firstPullPosition("yesterday")).toBeNull();
  });
});

describe("syncRequestSchema", () => {
  it("reads the current format, from the first answer or after a place", () => {
    for (const after of [null, POSITION, { ...POSITION, id: "" }]) {
      expect(
        syncRequestSchema.safeParse({
          version: SYNC_VERSION,
          attempts: [ATTEMPT],
          after,
        }).success,
      ).toBe(true);
    }
  });

  it("still reads the first format, which asks for no page", () => {
    const first = { version: FIRST_SYNC_VERSION, attempts: [ATTEMPT] };
    expect(syncRequestSchema.safeParse(first).success).toBe(true);
    expect(syncRequestSchema.safeParse({ ...first, after: null }).success).toBe(
      false,
    );
  });

  it("refuses a request in the current format without a place, or with a place it can't read", () => {
    const refused = [
      { version: SYNC_VERSION, attempts: [] },
      { version: SYNC_VERSION, attempts: [], after: { ...POSITION, id: "1" } },
      {
        version: SYNC_VERSION,
        attempts: [],
        after: { ...POSITION, receivedAt: "yesterday" },
      },
      { version: SYNC_VERSION, attempts: [], after: { ...POSITION, more: 1 } },
      { version: SYNC_VERSION + 1, attempts: [], after: null },
    ];
    for (const request of refused) {
      expect(syncRequestSchema.safeParse(request).success).toBe(false);
    }
  });

  it("refuses more answers than a batch takes", () => {
    expect(
      syncRequestSchema.safeParse({
        version: SYNC_VERSION,
        attempts: Array.from({ length: MAX_SYNC_BATCH + 1 }, () => ATTEMPT),
        after: null,
      }).success,
    ).toBe(false);
  });
});

describe("syncResponseSchema", () => {
  const answer = {
    version: SYNC_VERSION,
    studentId: ATTEMPT.studentId,
    stored: [ATTEMPT.id],
    subjects: [{ curriculum: "palestine", subject: "math", grade: 7 }],
    pulled: [{ attempt: ATTEMPT, receivedAt: POSITION.receivedAt }],
    next: POSITION,
    more: false,
    count: 1,
  };

  it("reads an answer with a page of the student's answers", () => {
    expect(syncResponseSchema.safeParse(answer).success).toBe(true);
  });

  it("reads an empty page that ends where a first sync starts", () => {
    expect(
      syncResponseSchema.safeParse({ ...answer, pulled: [], next: null })
        .success,
    ).toBe(true);
  });

  it("refuses an answer that names no student, or no end of its page", () => {
    for (const response of [
      { ...answer, studentId: "" },
      { ...answer, studentId: undefined },
      { ...answer, next: undefined },
    ]) {
      expect(syncResponseSchema.safeParse(response).success).toBe(false);
    }
  });

  it("refuses a page longer than a page, or a count below zero", () => {
    const refused = [
      {
        ...answer,
        pulled: Array.from({ length: PULL_PAGE_SIZE + 1 }, () => ({
          attempt: ATTEMPT,
          receivedAt: POSITION.receivedAt,
        })),
      },
      { ...answer, count: -1 },
      { ...answer, count: 1.5 },
      { ...answer, more: undefined },
    ];
    for (const response of refused) {
      expect(syncResponseSchema.safeParse(response).success).toBe(false);
    }
  });

  it("fits a full page of the largest answers the schema accepts in one response", () => {
    const longId = (n: number) => `${n}`.padEnd(ID_MAX_LENGTH, "a");
    // The texts that take any character get the one JSON writes longest: a
    // control character, written as six bytes (\u0001).
    const longest = "\u0001";
    expect(JSON.stringify(longest)).toHaveLength(2 + 6);
    const largest: Attempt = {
      ...ATTEMPT,
      studentId: longest.repeat(64),
      curriculum: longId(1),
      subject: longId(2),
      unit: longId(3),
      skill: longId(4),
      templateId: longId(5),
      templateVersion: 2 ** 31 - 1,
      numbers: Object.fromEntries(
        Array.from({ length: MAX_ITEM_NUMBERS }, (_, i) => [
          `${i}`.padEnd(MAX_NUMBER_NAME_LENGTH, longest),
          Number.MIN_SAFE_INTEGER,
        ]),
      ),
      answer: longest.repeat(MAX_ANSWER_LENGTH),
      correct: false,
      misconceptionId: null,
      ambiguousMisconceptionIds: Array.from(
        { length: MAX_TEMPLATE_MISCONCEPTIONS },
        (_, i) => longId(10 + i),
      ),
    };
    const page = {
      ...answer,
      pulled: Array.from({ length: PULL_PAGE_SIZE }, () => ({
        attempt: largest,
        receivedAt: POSITION.receivedAt,
      })),
    };

    expect(syncResponseSchema.safeParse(page).success).toBe(true);
    // Vercel answers at most 4.5 MB; even this page stays under half of it
    // (about 2 MB), where the app's real answers make about 60 kB a page.
    expect(new TextEncoder().encode(JSON.stringify(page)).length).toBeLessThan(
      4_500_000 / 2,
    );
  });
});
