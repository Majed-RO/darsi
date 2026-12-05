// Factories for integration tests: each makes exactly the rows a test needs,
// with synthetic data only. Tables are emptied before every test
// (test/db/worker-setup.ts), so nothing is shared between tests.
import type { Teacher } from "@/server/auth/teacher";
import { db } from "@/server/db";

let sequence = 0;

/** A Clerk user ID no other test row uses. */
export function makeClerkId(): string {
  return `user_test_${++sequence}`;
}

/**
 * A workspace with its owner, as after an allowed teacher's first sign-in.
 * Returns the owner as the signed-in teacher that use cases take.
 */
export async function makeWorkspace(
  overrides: { name?: string; email?: string; clerkUserId?: string } = {},
): Promise<Teacher> {
  const n = ++sequence;
  const clerkUserId = overrides.clerkUserId ?? `user_test_${n}`;
  const name = overrides.name ?? `Teacher ${n}`;
  const email = overrides.email ?? `teacher-${n}@example.com`;
  const user = await db.user.create({
    data: {
      clerkUserId,
      name,
      email,
      memberships: {
        create: { role: "OWNER", workspace: { create: { name } } },
      },
    },
    select: { id: true, memberships: { select: { workspaceId: true } } },
  });
  return {
    kind: "teacher",
    userId: user.id,
    workspaceId: user.memberships[0]!.workspaceId,
    name,
    email,
  };
}

/**
 * A class in the teacher's workspace. A test of their order gives each one a
 * `createdAt`: two classes made one after the other can share a millisecond.
 */
export async function makeClass(
  teacher: Teacher,
  overrides: { name?: string; grade?: number; createdAt?: Date } = {},
): Promise<{ id: string; name: string; grade: number }> {
  return db.class.create({
    data: {
      workspaceId: teacher.workspaceId,
      name: overrides.name ?? `Class ${++sequence}`,
      grade: overrides.grade ?? 7,
      createdAt: overrides.createdAt,
    },
    select: { id: true, name: true, grade: true },
  });
}

/** A subject in a class, taught by the teacher. Math, grade 7 by default. */
export async function makeSubject(
  teacher: Teacher,
  classId: string,
  overrides: {
    contentSubject?: string;
    contentGrade?: number;
    position?: number;
  } = {},
): Promise<{ id: string }> {
  return db.subject.create({
    data: {
      classId,
      teacherId: teacher.userId,
      contentSubject: overrides.contentSubject ?? "math",
      contentGrade: overrides.contentGrade ?? 7,
      position: overrides.position ?? 0,
    },
    select: { id: true },
  });
}
