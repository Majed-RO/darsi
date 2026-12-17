import "server-only";

import type { CheckedStudent } from "@/domain/students-check";
import { db } from "@/server/db";

// The students check (ADR 015): which of the students stored on a phone still
// exist, so the phone removes everything of those a teacher deleted. It needs
// no session, since a deleted student has none and a switched-out student
// isn't signed in, and it tells nothing to whoever doesn't already hold a
// student's ID with their code: the IDs are long and random, and the answer
// holds IDs only, never a name.

/**
 * The IDs of the given students who still exist with that sign-in code. An
 * ID with another student's code, or a code with another student's ID, isn't
 * one of them.
 */
export async function existingStudents(
  students: readonly CheckedStudent[],
): Promise<string[]> {
  if (students.length === 0) return [];
  const found = await db.student.findMany({
    where: {
      OR: students.map(({ id, code }) => ({ id, signInCode: code })),
    },
    select: { id: true },
  });
  return found.map(({ id }) => id);
}
