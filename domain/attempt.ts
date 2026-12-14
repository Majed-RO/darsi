// Attempts (ADR 007): one record for each answer a student gives, made on the
// phone and never changed afterwards. Progress is computed from attempts, and
// the server checks each one again from what it records: the content place and
// version, the template and its version, the seed and the numbers it gave.

import { z } from "zod";

import { idSchema, gradeSchema } from "./content.ts";
import { LEVELS } from "./item.ts";
import { MAX_SEED } from "./rng.ts";

export const ATTEMPT_KINDS = ["diagnostic", "practice"] as const;

export type AttemptKind = (typeof ATTEMPT_KINDS)[number];

/** A student gets a second try after a wrong first answer, and no third. */
export const MAX_TRIES = 2;

/** Each item offers two hints, on request. */
export const MAX_HINTS = 2;

export const attemptSchema = z.strictObject({
  /** Made on the phone, so the server stores each answer once. */
  id: z.uuid(),
  studentId: z.string().min(1),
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
  templateVersion: z.int().min(1),
  /** The template's level, kept so mastery doesn't change with the content. */
  level: z.literal([...LEVELS]),
  seed: z.int().min(0).max(MAX_SEED),
  /** The numbers the seed gave, so the server can compare its own. */
  numbers: z.record(z.string(), z.int()),

  /** The same for every try at one item: a UUID made with the item. */
  itemKey: z.uuid(),
  tryNumber: z.int().min(1).max(MAX_TRIES),
  /** Hints the student had seen before giving this answer. */
  hintsBefore: z.int().min(0).max(MAX_HINTS),
  /** As `encodeAnswer` writes it. */
  answer: z.string().min(1),
  /** The phone's verdict; the server records its own beside it. */
  correct: z.boolean(),
  /**
   * The entry of the subject's misconception library a wrong answer showed,
   * or null: none matched, or more than one did.
   */
  misconceptionId: idSchema.nullable(),
  /** When the student answered, by the phone's clock (ISO 8601, UTC). */
  answeredAt: z.iso.datetime(),
});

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
 * which misconception messages the content is missing.
 */
export function isUnmatchedWrong(
  attempt: Pick<Attempt, "correct" | "misconceptionId">,
): boolean {
  return !attempt.correct && attempt.misconceptionId === null;
}
