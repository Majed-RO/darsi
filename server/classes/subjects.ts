import type { Teacher } from "@/server/auth/teacher";
import { db } from "@/server/db";
import { isUniqueViolation } from "@/server/db-errors";

import { AVAILABLE_CONTENT } from "./available-content";

// The subjects inside a class (ADR 014). Like every use case, it works only
// inside the signed-in teacher's workspace (ADR 006).

/** The content a new subject points to. */
export type NewSubject = { contentSubject: string; contentGrade: number };

export type AddSubjectResult =
  | { ok: true; id: string }
  | {
      ok: false;
      reason: "class-not-found" | "unknown-content" | "already-added";
    };

/**
 * Adds a subject to one of the teacher's classes, taught by that teacher.
 * The content must be available, and a class has each content subject once.
 */
export async function addSubject(
  teacher: Teacher,
  classId: string,
  content: NewSubject,
): Promise<AddSubjectResult> {
  const found = await db.class.findFirst({
    where: { id: classId, workspaceId: teacher.workspaceId },
    select: { id: true, _count: { select: { subjects: true } } },
  });
  if (!found) return { ok: false, reason: "class-not-found" };

  const option = AVAILABLE_CONTENT.find(
    ({ subject, grade }) =>
      subject === content.contentSubject && grade === content.contentGrade,
  );
  if (!option) return { ok: false, reason: "unknown-content" };

  try {
    const subject = await db.subject.create({
      data: {
        classId: found.id,
        teacherId: teacher.userId,
        contentSubject: option.subject,
        contentGrade: option.grade,
        // Shown after the class's other subjects. Two subjects added at the
        // same moment may share a position; they're then shown in the order
        // they were added.
        position: found._count.subjects,
      },
      select: { id: true },
    });
    return { ok: true, id: subject.id };
  } catch (error) {
    // The unique class-and-subject pair: this subject is already there.
    if (isUniqueViolation(error)) return { ok: false, reason: "already-added" };
    throw error;
  }
}
