import "server-only";

import { skillTemplates } from "@content/templates";

import { type Attempt, attemptSchema } from "@/domain/attempt";
import { samePlace } from "@/domain/content";
import { recheckAttempt } from "@/domain/recheck";
import {
  PULL_PAGE_SIZE,
  type PulledAttempt,
  type PullPosition,
} from "@/domain/sync";
import type { Prisma } from "@/prisma/generated/client/client";
import type { SignedInStudent } from "@/server/auth/student-session";
import { db } from "@/server/db";

// Receiving a student's answers from their phone (ADR 015). Each answer is
// checked again with the server's copy of the content and stored once, by the
// ID the phone made. An answer the server can't place in one of the class's
// subjects, or can't check, or checks differently, is stored and flagged:
// never dropped, since it's evidence of what the student did.

export type ReceiveResult =
  /** The IDs of the given answers the server now has, stored before or now. */
  | { ok: true; stored: string[] }
  /** One of the answers is another student's: nothing was stored. */
  | { ok: false; reason: "other-student" };

/**
 * Stores a signed-in student's answers, each once, after checking it again.
 * Sending the same answers again, or at the same moment from two tabs,
 * stores nothing more and gives the same IDs back.
 */
export async function receiveAttempts(
  student: SignedInStudent,
  attempts: readonly Attempt[],
): Promise<ReceiveResult> {
  if (attempts.some((attempt) => attempt.studentId !== student.studentId)) {
    return { ok: false, reason: "other-student" };
  }
  if (attempts.length === 0) return { ok: true, stored: [] };
  const subjects = await db.subject.findMany({
    where: { class: { students: { some: { id: student.studentId } } } },
    select: {
      id: true,
      contentCurriculum: true,
      contentSubject: true,
      contentGrade: true,
    },
  });
  const rows = attempts.map((attempt) => {
    const subject = subjects.find((s) =>
      samePlace(
        {
          curriculum: s.contentCurriculum,
          subject: s.contentSubject,
          grade: s.contentGrade,
        },
        attempt,
      ),
    );
    return toRow(attempt, subject?.id ?? null);
  });

  // One statement inserts the batch, skipping the answers already stored.
  // The answers are received when that statement starts (the column's
  // default, statement_timestamp()), after two limits are set: 30 seconds
  // for the insert, and 30 seconds of waiting idle inside the transaction (a
  // stalled connection before the COMMIT), past which the database ends it
  // and nothing is stored. They keep the time from receiving an answer to
  // its becoming visible short, though not bounded (the COMMIT itself can
  // take longer): the pull reads answers by that time with an overlap
  // window, and its count check catches one that became visible later.
  await db.$transaction([
    db.$executeRaw`SET LOCAL statement_timeout = '30s'`,
    db.$executeRaw`SET LOCAL idle_in_transaction_session_timeout = '30s'`,
    db.attempt.createMany({ data: rows, skipDuplicates: true }),
  ]);
  const stored = await db.attempt.findMany({
    where: {
      studentId: student.studentId,
      id: { in: attempts.map((attempt) => attempt.id) },
    },
    select: { id: true },
  });
  return { ok: true, stored: stored.map(({ id }) => id) };
}

/** A page of a student's answers, and how many the server has. */
export interface PullPage {
  /** In the order the server received them, as their phone recorded them. */
  pulled: PulledAttempt[];
  /**
   * Where the page ended: its last answer, even one left out of `pulled`, or
   * `after` when it's empty.
   */
  next: PullPosition | null;
  /** Whether more of the student's answers follow, in the next page. */
  more: boolean;
  /** All of the student's answers on the server. */
  count: number;
}

/**
 * A page of the signed-in student's answers, in the order the server received
 * them (by `receivedAt`, then by ID), after `after`, or from the first when
 * it's null; and how many answers of the student's the server has. Only the
 * student's own answers, whatever `after` says.
 */
export async function pullAttempts(
  student: SignedInStudent,
  after: PullPosition | null,
): Promise<PullPage> {
  const [rows, count] = await db.$transaction(
    [
      db.attempt.findMany({
        where: { studentId: student.studentId, ...afterPosition(after) },
        orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
        // One more than a page tells whether more follow.
        take: PULL_PAGE_SIZE + 1,
      }),
      db.attempt.count({ where: { studentId: student.studentId } }),
    ],
    // The page and the count from one snapshot of the database, so an answer
    // committed between the two reads can't make them disagree.
    { isolationLevel: "RepeatableRead" },
  );
  const page = rows.slice(0, PULL_PAGE_SIZE);
  const last = page.at(-1);
  return {
    pulled: page.flatMap(toPulled),
    next: last
      ? { receivedAt: last.receivedAt.toISOString(), id: last.id }
      : after,
    more: rows.length > PULL_PAGE_SIZE,
    count,
  };
}

/** The answers after a place in the order the server received them. */
function afterPosition(
  after: PullPosition | null,
): Prisma.AttemptWhereInput | undefined {
  if (after === null) return undefined;
  const at = new Date(after.receivedAt);
  // No ID yet (a sync's first page): every answer received from that time.
  // An ID can't be compared with "", since the column is a UUID.
  if (after.id === "") return { receivedAt: { gte: at } };
  return {
    OR: [{ receivedAt: { gt: at } }, { receivedAt: at, id: { gt: after.id } }],
  };
}

type AttemptRow = Awaited<ReturnType<typeof db.attempt.findMany>>[number];

/**
 * A stored answer as its phone recorded it, with that phone's verdict: the
 * student's level on another phone then follows what they saw. Every stored
 * answer passed the same schema on its way in; one that no longer does (a
 * bound added since) is left out rather than failing the whole page, and the
 * page's `next` still moves past it.
 */
function toPulled(row: AttemptRow): PulledAttempt[] {
  const attempt = attemptSchema.safeParse({
    id: row.id,
    studentId: row.studentId,
    kind: row.kind,
    curriculum: row.contentCurriculum,
    subject: row.contentSubject,
    grade: row.contentGrade,
    unit: row.unit,
    contentVersion: row.contentVersion,
    skill: row.skill,
    templateId: row.templateId,
    templateVersion: row.templateVersion,
    level: row.level,
    seed: Number(row.seed),
    numbers: row.numbers,
    itemKey: row.itemKey,
    tryNumber: row.tryNumber,
    hintsBefore: row.hintsBefore,
    answer: row.answer,
    correct: row.deviceCorrect,
    misconceptionId: row.misconceptionId,
    ambiguousMisconceptionIds: row.ambiguousMisconceptionIds,
    answeredAt: row.answeredAt.toISOString(),
  });
  if (!attempt.success) return [];
  return [{ attempt: attempt.data, receivedAt: row.receivedAt.toISOString() }];
}

/** An answer as a row, with the server's verdict and its flag. */
function toRow(
  attempt: Attempt,
  subjectId: string | null,
): Prisma.AttemptCreateManyInput {
  const recheck = recheckAttempt(attempt, skillTemplates);
  return {
    id: attempt.id,
    studentId: attempt.studentId,
    subjectId,
    kind: attempt.kind,
    contentCurriculum: attempt.curriculum,
    contentSubject: attempt.subject,
    contentGrade: attempt.grade,
    unit: attempt.unit,
    contentVersion: attempt.contentVersion,
    skill: attempt.skill,
    templateId: attempt.templateId,
    templateVersion: attempt.templateVersion,
    level: attempt.level,
    seed: BigInt(attempt.seed),
    numbers: attempt.numbers,
    itemKey: attempt.itemKey,
    tryNumber: attempt.tryNumber,
    hintsBefore: attempt.hintsBefore,
    answer: attempt.answer,
    deviceCorrect: attempt.correct,
    serverCorrect: recheck.serverCorrect,
    misconceptionId: attempt.misconceptionId,
    ambiguousMisconceptionIds: attempt.ambiguousMisconceptionIds,
    flagged: subjectId === null || recheck.problem !== undefined,
    answeredAt: new Date(attempt.answeredAt),
  };
}
