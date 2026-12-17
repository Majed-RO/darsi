// The sync's payload (ADR 015): what the phone sends to `POST /api/sync` and
// what the server answers. Shared by both, so they can't disagree on it.
//
// Each request sends some of the student's waiting answers, and its answer
// brings back a page of the student's answers the phone may not have yet:
// those another phone sent, for example. Example: Laila practises at school
// on one phone, then signs in at home on another; that phone's first sync
// brings her answers from school, so her level goes on where it was.

import { z } from "zod";

import { attemptSchema } from "./attempt.ts";
import { gradeSchema, idSchema } from "./content.ts";

/**
 * The payload's format version. A phone keeps an old copy of the app until it
 * updates, so the server checks which format a request is in; a new format
 * gets a new number, and the server keeps reading the old one.
 */
export const SYNC_VERSION = 2;

/**
 * The format before answers came back to the phone: the server still stores
 * its answers and sends its subjects, without a page of answers.
 */
export const FIRST_SYNC_VERSION = 1;

/** The most answers one request carries: a round makes at most 10. */
export const MAX_SYNC_BATCH = 50;

/** The most answers one answer brings back; the rest come page by page. */
export const PULL_PAGE_SIZE = 200;

/**
 * How long before the newest answer it has a phone starts each sync's first
 * page: answers stored by two syncs at nearly the same moment can become
 * visible in the other order, so a few minutes are read again. The ones the
 * phone already has are skipped by ID.
 */
export const PULL_OVERLAP_MS = 5 * 60 * 1000;

/**
 * A place in the order the server received the student's answers: by the time
 * it received them (its own clock), then by ID, since one request's answers
 * all share one time. A page holds the answers after it.
 */
export const pullPositionSchema = z.strictObject({
  receivedAt: z.iso.datetime(),
  /** Empty for the first answer received at that time. */
  id: z.union([z.literal(""), z.uuid()]),
});

export type PullPosition = z.infer<typeof pullPositionSchema>;

/**
 * Where a sync's first page starts: a few minutes before the newest answer
 * the phone has from the server, or from the student's first answer when it
 * has none.
 */
export function firstPullPosition(
  newestReceivedAt: string | undefined,
): PullPosition | null {
  const newest =
    newestReceivedAt === undefined ? NaN : Date.parse(newestReceivedAt);
  // A time the phone can't read: everything is read again.
  if (Number.isNaN(newest)) return null;
  return {
    receivedAt: new Date(newest - PULL_OVERLAP_MS).toISOString(),
    id: "",
  };
}

const attempts = z.array(attemptSchema).max(MAX_SYNC_BATCH);

const subjects = z.array(
  z.strictObject({
    curriculum: idSchema,
    subject: idSchema,
    grade: gradeSchema,
  }),
);

/**
 * The IDs of the request's answers the server now has, whether this request
 * stored them or an earlier one did: those leave the phone's queue.
 */
const stored = z.array(z.uuid());

export const syncRequestSchema = z.discriminatedUnion("version", [
  z.strictObject({
    version: z.literal(SYNC_VERSION),
    /** None when no answer waits: the phone still asks for its subjects. */
    attempts,
    /** The page starts after this place; from the first answer when null. */
    after: pullPositionSchema.nullable(),
  }),
  z.strictObject({ version: z.literal(FIRST_SYNC_VERSION), attempts }),
]);

export type SyncRequest = z.input<typeof syncRequestSchema>;

/** An answer the server has, as the phone that gave it recorded it. */
export const pulledAttemptSchema = z.strictObject({
  attempt: attemptSchema,
  /** When the server received it, by its own clock. */
  receivedAt: z.iso.datetime(),
});

export type PulledAttempt = z.infer<typeof pulledAttemptSchema>;

export const syncResponseSchema = z.strictObject({
  version: z.literal(SYNC_VERSION),
  /**
   * The student the session names, whom everything below is about: another
   * tab may have signed another student in since the request was made.
   */
  studentId: z.string().min(1),
  stored,
  /** The student's class subjects, as sign-in sends them. */
  subjects,
  /** The student's answers after the request's place, in order. */
  pulled: z.array(pulledAttemptSchema).max(PULL_PAGE_SIZE),
  /**
   * Where the page ended, for the next one to start after: its last answer,
   * even one the server couldn't send back, so a page of those can't stop
   * the rest; the request's place when the page is empty.
   */
  next: pullPositionSchema.nullable(),
  /** Whether more of them follow, in the next page. */
  more: z.boolean(),
  /**
   * How many answers of the student's the server has: when the phone has a
   * different number once the pages end, it reads them all again.
   */
  count: z.int().min(0),
});

export type SyncResponse = z.infer<typeof syncResponseSchema>;

/** The answer to a request in the first format. */
export type FirstSyncResponse = {
  version: typeof FIRST_SYNC_VERSION;
  stored: string[];
  subjects: SyncResponse["subjects"];
};
