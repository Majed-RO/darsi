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
