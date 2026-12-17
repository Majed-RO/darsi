// The sync's payload (ADR 015): what the phone sends to `POST /api/sync` and
// what the server answers. Shared by both, so they can't disagree on it.

import { z } from "zod";

import { attemptSchema } from "./attempt.ts";
import { gradeSchema, idSchema } from "./content.ts";

/**
 * The payload's format version. A phone keeps an old copy of the app until it
 * updates, so the server checks which format a request is in; a new format
 * gets a new number, and the server can keep reading the old one.
 */
export const SYNC_VERSION = 1;

/** The most answers one request carries: a round makes at most 10. */
export const MAX_SYNC_BATCH = 50;

export const syncRequestSchema = z.strictObject({
  version: z.literal(SYNC_VERSION),
  /** None when no answer waits: the phone still asks for its subjects. */
  attempts: z.array(attemptSchema).max(MAX_SYNC_BATCH),
});

export type SyncRequest = z.input<typeof syncRequestSchema>;

export const syncResponseSchema = z.strictObject({
  version: z.literal(SYNC_VERSION),
  /**
   * The IDs of the request's answers the server now has, whether this request
   * stored them or an earlier one did: those leave the phone's queue.
   */
  stored: z.array(z.uuid()),
  /** The student's class subjects, as sign-in sends them. */
  subjects: z.array(
    z.strictObject({
      curriculum: idSchema,
      subject: idSchema,
      grade: gradeSchema,
    }),
  ),
});

export type SyncResponse = z.infer<typeof syncResponseSchema>;
