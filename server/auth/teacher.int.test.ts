import { describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import { makeClerkId, makeWorkspace } from "@/test/factories";

import { type ClerkProfile, resolveTeacher } from "./teacher";

const allowlist = ["teacher@example.com", "second@example.com"];

/** Stands in for Clerk: returns this profile, and counts the calls. */
function clerkReturns(profile: ClerkProfile | undefined) {
  return vi.fn(async () => profile);
}

const allowedProfile: ClerkProfile = {
  name: "Teacher",
  email: "teacher@example.com",
  emailVerified: true,
};

async function rowCounts() {
  const [users, workspaces, memberships] = await Promise.all([
    db.user.count(),
    db.workspace.count(),
    db.membership.count(),
  ]);
  return { users, workspaces, memberships };
}

describe("resolveTeacher", () => {
  it("creates the user, the workspace and the owner membership at an allowed teacher's first sign-in", async () => {
    const clerkUserId = makeClerkId();

    const check = await resolveTeacher(clerkUserId, {
      allowlist,
      loadProfile: clerkReturns(allowedProfile),
    });

    expect(check).toEqual({
      allowed: true,
      teacher: {
        kind: "teacher",
        userId: expect.any(String),
        workspaceId: expect.any(String),
        name: "Teacher",
        email: "teacher@example.com",
      },
    });
    expect(await rowCounts()).toEqual({
      users: 1,
      workspaces: 1,
      memberships: 1,
    });
    const membership = await db.membership.findFirstOrThrow({
      include: { user: true, workspace: true },
    });
    expect(membership.role).toBe("OWNER");
    expect(membership.user.clerkUserId).toBe(clerkUserId);
    expect(membership.workspace.name).toBe("Teacher");
  });

  it("refuses an email that isn't on the allowlist, and stores nothing", async () => {
    const check = await resolveTeacher(makeClerkId(), {
      allowlist,
      loadProfile: clerkReturns({
        ...allowedProfile,
        email: "someone@example.com",
      }),
    });

    expect(check).toEqual({ allowed: false });
    expect(await rowCounts()).toEqual({
      users: 0,
      workspaces: 0,
      memberships: 0,
    });
  });

  it("refuses an unverified email, even on the allowlist, and stores nothing", async () => {
    const check = await resolveTeacher(makeClerkId(), {
      allowlist,
      loadProfile: clerkReturns({ ...allowedProfile, emailVerified: false }),
    });

    expect(check).toEqual({ allowed: false });
    expect(await rowCounts()).toEqual({
      users: 0,
      workspaces: 0,
      memberships: 0,
    });
  });

  it("refuses a Clerk user without an email, and stores nothing", async () => {
    const check = await resolveTeacher(makeClerkId(), {
      allowlist,
      loadProfile: clerkReturns(undefined),
    });

    expect(check).toEqual({ allowed: false });
    expect(await rowCounts()).toEqual({
      users: 0,
      workspaces: 0,
      memberships: 0,
    });
  });

  it("matches Clerk's email whatever its case, and stores it in lowercase", async () => {
    const check = await resolveTeacher(makeClerkId(), {
      allowlist,
      loadProfile: clerkReturns({
        ...allowedProfile,
        email: "Teacher@Example.com",
      }),
    });

    expect(check.allowed).toBe(true);
    expect((await db.user.findFirstOrThrow()).email).toBe(
      "teacher@example.com",
    );
  });

  it("finds a known teacher's workspace without asking Clerk again", async () => {
    const teacher = await makeWorkspace({ email: "second@example.com" });
    const user = await db.user.findUniqueOrThrow({
      where: { id: teacher.userId },
    });
    const loadProfile = clerkReturns(allowedProfile);

    const check = await resolveTeacher(user.clerkUserId, {
      allowlist,
      loadProfile,
    });

    expect(check).toEqual({ allowed: true, teacher });
    expect(loadProfile).not.toHaveBeenCalled();
    expect(await rowCounts()).toEqual({
      users: 1,
      workspaces: 1,
      memberships: 1,
    });
  });

  it("gives each of two teachers only their own workspace", async () => {
    const first = await makeWorkspace({ email: "teacher@example.com" });
    const second = await makeWorkspace({ email: "second@example.com" });
    expect(first.workspaceId).not.toBe(second.workspaceId);

    for (const teacher of [first, second]) {
      const { clerkUserId } = await db.user.findUniqueOrThrow({
        where: { id: teacher.userId },
      });
      const check = await resolveTeacher(clerkUserId, {
        allowlist,
        loadProfile: clerkReturns(allowedProfile),
      });
      expect(check).toEqual({ allowed: true, teacher });
    }
  });

  it("refuses a known teacher whose email was taken off the allowlist, and keeps their data", async () => {
    const teacher = await makeWorkspace({ email: "removed@example.com" });
    const user = await db.user.findUniqueOrThrow({
      where: { id: teacher.userId },
    });

    const check = await resolveTeacher(user.clerkUserId, {
      allowlist,
      loadProfile: clerkReturns(allowedProfile),
    });

    expect(check).toEqual({ allowed: false });
    expect(await rowCounts()).toEqual({
      users: 1,
      workspaces: 1,
      memberships: 1,
    });
  });

  it("creates one workspace when the same teacher's first requests arrive at the same moment", async () => {
    // Several rounds, so the requests really overlap at least once.
    for (let round = 0; round < 5; round++) {
      const clerkUserId = makeClerkId();
      const email = `teacher-${round}@example.com`;
      const checks = await Promise.all(
        Array.from({ length: 4 }, () =>
          resolveTeacher(clerkUserId, {
            allowlist: [email],
            loadProfile: clerkReturns({ ...allowedProfile, email }),
          }),
        ),
      );

      const workspaceIds = new Set(
        checks.map((check) => check.allowed && check.teacher.workspaceId),
      );
      expect(workspaceIds.size).toBe(1);
      expect(workspaceIds.has(false)).toBe(false);
    }
    expect(await rowCounts()).toEqual({
      users: 5,
      workspaces: 5,
      memberships: 5,
    });
  });
});
