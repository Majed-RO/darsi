// Attempts (ADR 007): one record for each answer a student gives, made on the
// phone and never changed afterwards. Progress is computed from attempts, and
// the server checks each one again from what it records: the content place and
// version, the template and its version, the seed and the numbers it gave.

import { z } from "zod";

import { DIDNT_KNOW } from "./answer.ts";
import { idSchema, gradeSchema } from "./content.ts";
import {
  LEVELS,
  MAX_ITEM_NUMBERS,
  MAX_NUMBER_NAME_LENGTH,
  MAX_TEMPLATE_MISCONCEPTIONS,
} from "./item.ts";
import { MAX_SEED } from "./rng.ts";

/**
 * Why an item was given: the diagnostic test; practice the student chose; a
 * review a repeated misconception suggested; or the review that comes some
 * days after a skill is mastered.
 */
export const ATTEMPT_KINDS = [
  "diagnostic",
  "practice",
  "suggested-review",
  "review",
] as const;

export type AttemptKind = (typeof ATTEMPT_KINDS)[number];

/**
 * Whether an attempt shows how the student practises a skill: every kind
 * but the diagnostic's, which places a student rather than practising.
 */
export function isPractice(attempt: Pick<Attempt, "kind">): boolean {
  return attempt.kind !== "diagnostic";
}

/** A student gets a second try after a wrong first answer, and no third. */
export const MAX_TRIES = 2;

/** Each item offers two hints, on request. */
export const MAX_HINTS = 2;

// What the server's database can store, so an attempt this schema accepts is
// never refused by it: a template version fits a 4-byte integer, and text
// holds no NUL character, which PostgreSQL's text and JSON can't store.
const MAX_INT4 = 2 ** 31 - 1;
const NO_NUL = /^[^\0]*$/;

// Bounds on what can grow, far above anything the app records, so a stored
// attempt stays small: the server sends them back to phones in pages of 200
// (ADR 015), and a page must always fit in one response. Those on the item's
// numbers and misconceptions come from the templates' own (`item.ts`), so the
// content never makes an answer these refuse.

/** The longest answer: a safe integer with its minus takes 17 characters. */
export const MAX_ANSWER_LENGTH = 32;

/** The longest student ID: the server's are much shorter. */
const MAX_STUDENT_ID_LENGTH = 64;

export const attemptSchema = z
  .strictObject({
    /** Made on the phone, so the server stores each answer once. */
    id: z.uuid(),
    studentId: z.string().min(1).max(MAX_STUDENT_ID_LENGTH),
    kind: z.enum(ATTEMPT_KINDS),

    /** Where the unit is in the content: the phone doesn't know subject IDs. */
    curriculum: idSchema,
    subject: idSchema,
    grade: gradeSchema,
    unit: idSchema,
    /** The unit's content version when the item was given. */
    contentVersion: z.string().regex(/^[0-9a-f]{16}$/),
    skill: idSchema,

    templateId: idSchema,
    templateVersion: z.int().min(1).max(MAX_INT4),
    /** The template's level, kept so mastery doesn't change with the content. */
    level: z.literal([...LEVELS]),
    seed: z.int().min(0).max(MAX_SEED),
    /** The numbers the seed gave, so the server can compare its own. */
    numbers: z
      .record(z.string().max(MAX_NUMBER_NAME_LENGTH).regex(NO_NUL), z.int())
      .refine((numbers) => Object.keys(numbers).length <= MAX_ITEM_NUMBERS, {
        message: `at most ${MAX_ITEM_NUMBERS} numbers`,
      }),

    /** The same for every try at one item: a UUID made with the item. */
    itemKey: z.uuid(),
    tryNumber: z.int().min(1).max(MAX_TRIES),
    /** Hints the student had seen before giving this answer. */
    hintsBefore: z.int().min(0).max(MAX_HINTS),
    /** As `encodeAnswer` writes it. */
    answer: z.string().min(1).max(MAX_ANSWER_LENGTH).regex(NO_NUL),
    /** The phone's verdict; the server records its own beside it. */
    correct: z.boolean(),
    /**
     * The entry of the subject's misconception library a wrong answer showed,
     * or null: none matched, or more than one did.
     */
    misconceptionId: idSchema.nullable(),
    /**
     * The entries a wrong answer matched when two or more did, so it was
     * attributed to none; empty otherwise. Answers saved before this field
     * existed read as empty.
     */
    ambiguousMisconceptionIds: z
      .array(idSchema)
      .max(MAX_TEMPLATE_MISCONCEPTIONS)
      .default([]),
    /** When the student answered, by the phone's clock (ISO 8601, UTC). */
    answeredAt: z.iso.datetime(),
  })
  .refine(
    (attempt) =>
      attempt.ambiguousMisconceptionIds.length === 0 ||
      (!attempt.correct &&
        attempt.misconceptionId === null &&
        attempt.ambiguousMisconceptionIds.length > 1),
    {
      path: ["ambiguousMisconceptionIds"],
      message:
        "only a wrong answer attributed to no misconception lists the two or more it matched",
    },
  )
  .refine(
    (attempt) =>
      attempt.answer !== DIDNT_KNOW ||
      (attempt.kind === "diagnostic" &&
        !attempt.correct &&
        attempt.misconceptionId === null &&
        attempt.ambiguousMisconceptionIds.length === 0),
    {
      path: ["answer"],
      message:
        "only the diagnostic takes a student not knowing, as a wrong answer that shows no misconception",
    },
  );

export type Attempt = z.infer<typeof attemptSchema>;

/**
 * Whether an attempt can count toward mastery: the first try at an item,
 * without a hint. Whether it was right, and at which level, is the mastery
 * rule's to judge.
 */
export function countsTowardMastery(
  attempt: Pick<Attempt, "tryNumber" | "hintsBefore">,
): boolean {
  return attempt.tryNumber === 1 && attempt.hintsBefore === 0;
}

/**
 * Whether a wrong answer matched no known misconception: the evidence for
 * which misconception messages the content is missing. An answer that two or
 * more misconceptions give matched them, though it's attributed to none. A
 * student who said they don't know gave no answer to match.
 */
export function isUnmatchedWrong(
  attempt: Pick<
    Attempt,
    "answer" | "correct" | "misconceptionId" | "ambiguousMisconceptionIds"
  >,
): boolean {
  return (
    !attempt.correct &&
    attempt.answer !== DIDNT_KNOW &&
    attempt.misconceptionId === null &&
    attempt.ambiguousMisconceptionIds.length === 0
  );
}
