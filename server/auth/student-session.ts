import "server-only";

import type { ContentPlace } from "@/domain/content";
import { db } from "@/server/db";
import type { Prisma } from "@/prisma/generated/client/client";

import { hashSessionToken, newSessionToken } from "./session-token";

// Students' sessions (ADR 005). A session starts when a student signs in and
// lasts 180 days, because family phones are shared and the app lock, not the
// session, protects an open one. It ends earlier when it's revoked: on a PIN
// reset, when the student switches, or when another student signs in on the
// same phone.

export const SESSION_DAYS = 180;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The student a session belongs to, as the phone keeps them. */
export type SignedInStudent = {
  kind: "student";
  studentId: string;
  displayName: string;
  signInCode: string;
  /** Shown on the phone only when two stored students share a name. */
  className: string;
  /**
   * The content of the class's subjects, in the class's order: the practice
   * app shows only these (ADR 018).
   */
  subjects: ContentPlace[];
};

/** A new session: the token goes in the cookie and is never stored. */
export type NewSession = { token: string; expiresAt: Date };

export const SIGNED_IN_STUDENT = {
  id: true,
  displayName: true,
  signInCode: true,
  class: {
    select: {
      name: true,
      subjects: {
        select: {
          contentCurriculum: true,
          contentSubject: true,
          contentGrade: true,
        },
        // As the teacher's class page lists them.
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      },
    },
  },
} as const satisfies Prisma.StudentSelect;

export function toSignedInStudent(student: {
  id: string;
  displayName: string;
  signInCode: string;
  class: {
    name: string;
    subjects: {
      contentCurriculum: string;
      contentSubject: string;
      contentGrade: number;
    }[];
  };
}): SignedInStudent {
  return {
    kind: "student",
    studentId: student.id,
    displayName: student.displayName,
    signInCode: student.signInCode,
    className: student.class.name,
    subjects: student.class.subjects.map((subject) => ({
      curriculum: subject.contentCurriculum,
      subject: subject.contentSubject,
      grade: subject.contentGrade,
    })),
  };
}

/**
 * Starts a session for a student, inside the caller's transaction, so a
 * session exists only if the sign-in's other changes are saved too.
 */
export async function startStudentSession(
  tx: Prisma.TransactionClient,
  studentId: string,
  now: Date,
): Promise<NewSession> {
  const token = newSessionToken();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * DAY_MS);
  await tx.studentSession.create({
    data: {
      studentId,
      tokenHash: hashSessionToken(token),
      createdAt: now,
      expiresAt,
    },
  });
  return { token, expiresAt };
}

/**
 * The student whose session `token` is, or `undefined` if there's no such
 * session, or it has ended (expired or revoked), or the student was deleted.
 */
export async function studentForSession(
  token: string,
  { now = new Date() }: { now?: Date } = {},
): Promise<SignedInStudent | undefined> {
  const session = await db.studentSession.findFirst({
    where: {
      tokenHash: hashSessionToken(token),
      revokedAt: null,
      expiresAt: { gt: now },
    },
    select: { student: { select: SIGNED_IN_STUDENT } },
  });
  return session ? toSignedInStudent(session.student) : undefined;
}

/** Ends the session `token` is, if it's still open. */
export async function endStudentSession(
  token: string,
  { now = new Date() }: { now?: Date } = {},
): Promise<void> {
  await db.studentSession.updateMany({
    where: { tokenHash: hashSessionToken(token), revokedAt: null },
    data: { revokedAt: now },
  });
}
