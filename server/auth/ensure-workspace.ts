import { db } from "@/server/db";
import { Prisma } from "@/prisma/generated/client/client";

/** A teacher as Darsi knows them: their user and the workspace they own. */
export type TeacherIdentity = {
  userId: string;
  workspaceId: string;
  name: string;
  email: string;
};

/** What Clerk says about a person signing in for the first time. */
export type NewTeacher = {
  clerkUserId: string;
  name: string;
  /** Lowercase (see normalizeEmail). */
  email: string;
};

/** The teacher with this Clerk ID and the workspace they own, if they exist. */
export async function findTeacher(
  clerkUserId: string,
): Promise<TeacherIdentity | undefined> {
  const user = await db.user.findUnique({
    where: { clerkUserId },
    select: {
      id: true,
      name: true,
      email: true,
      memberships: {
        where: { role: "OWNER" },
        select: { workspaceId: true },
        take: 1,
      },
    },
  });
  if (!user) return undefined;
  const [membership] = user.memberships;
  // ensureWorkspace creates the user and the membership together, so a user
  // without a workspace means the data was changed by hand.
  if (!membership) throw new Error("This teacher has no workspace.");
  return {
    userId: user.id,
    workspaceId: membership.workspaceId,
    name: user.name,
    email: user.email,
  };
}

/**
 * Creates the teacher's user, workspace and owner membership at their first
 * sign-in, or returns the ones that exist. The caller has already checked the
 * allowlist.
 *
 * The three rows are made by one nested create, which Prisma runs as one
 * transaction. Two first requests at the same moment (two tabs, a double
 * click) both try it; the unique clerkUserId lets only one commit, the other
 * rolls back whole (so no empty workspace is left behind) and reads the
 * winner's workspace instead.
 */
export async function ensureWorkspace(
  teacher: NewTeacher,
): Promise<TeacherIdentity> {
  const existing = await findTeacher(teacher.clerkUserId);
  if (existing) return existing;
  try {
    const user = await db.user.create({
      data: {
        clerkUserId: teacher.clerkUserId,
        name: teacher.name,
        email: teacher.email,
        memberships: {
          create: {
            role: "OWNER",
            workspace: { create: { name: teacher.name } },
          },
        },
      },
      select: { id: true, memberships: { select: { workspaceId: true } } },
    });
    const [membership] = user.memberships;
    if (!membership) throw new Error("The new teacher has no workspace.");
    return {
      userId: user.id,
      workspaceId: membership.workspaceId,
      name: teacher.name,
      email: teacher.email,
    };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const winner = await findTeacher(teacher.clerkUserId);
    if (!winner) throw error;
    return winner;
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}
