import { Client } from "pg";
import { describe, expect, it } from "vitest";

import { db } from "@/server/db";
import { makeClerkId, makeWorkspace } from "@/test/factories";

import { ensureWorkspace } from "./ensure-workspace";

/**
 * Waits until some query in this database is blocked on a lock. It asks
 * through `db`, where each query is its own transaction: PostgreSQL keeps
 * pg_stat_activity frozen for the rest of a transaction, so asking from
 * inside one would keep seeing its first answer.
 */
async function untilBlockedOnLock(): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt++) {
    const [row] = await db.$queryRaw<{ waiting: number }[]>`
      select count(*)::int as waiting from pg_stat_activity
      where datname = current_database() and wait_event_type = 'Lock'`;
    if (row!.waiting > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("No query was blocked on a lock.");
}

describe("ensureWorkspace", () => {
  it("returns the existing workspace for a teacher who already has one", async () => {
    const teacher = await makeWorkspace();
    const { clerkUserId } = await db.user.findUniqueOrThrow({
      where: { id: teacher.userId },
    });

    const result = await ensureWorkspace({
      clerkUserId,
      name: "Another name",
      email: teacher.email,
    });

    expect(result).toEqual({
      userId: teacher.userId,
      workspaceId: teacher.workspaceId,
      name: teacher.name,
      email: teacher.email,
    });
    expect(await db.workspace.count()).toBe(1);
  });

  it("returns the winner's workspace when another request creates the same teacher first, and leaves no empty workspace", async () => {
    const clerkUserId = makeClerkId();
    const winner = new Client({ connectionString: process.env.DATABASE_URL });
    await winner.connect();
    try {
      // The other request: it has created the teacher but not committed yet.
      await winner.query("begin");
      await winner.query(
        `insert into "User" (id, "clerkUserId", name, email)
         values ('user-winner', $1, 'Winner', 'teacher@example.com')`,
        [clerkUserId],
      );
      await winner.query(
        `insert into "Workspace" (id, name) values ('workspace-winner', 'Winner')`,
      );
      await winner.query(
        `insert into "Membership" (id, "workspaceId", "userId", role)
         values ('membership-winner', 'workspace-winner', 'user-winner', 'OWNER')`,
      );

      // This request doesn't see the uncommitted teacher, so it tries to
      // create one, and its insert waits on the same Clerk ID.
      const loser = ensureWorkspace({
        clerkUserId,
        name: "Loser",
        email: "teacher@example.com",
      });
      await untilBlockedOnLock();
      await winner.query("commit");

      expect(await loser).toEqual({
        userId: "user-winner",
        workspaceId: "workspace-winner",
        name: "Winner",
        email: "teacher@example.com",
      });
    } finally {
      await winner.end();
    }
    expect(await db.workspace.count()).toBe(1);
    expect(await db.membership.count()).toBe(1);
  });
});

describe("the database", () => {
  it("refuses a second user with the same Clerk ID", async () => {
    const teacher = await makeWorkspace();
    const { clerkUserId } = await db.user.findUniqueOrThrow({
      where: { id: teacher.userId },
    });

    await expect(
      db.user.create({
        data: { clerkUserId, name: "Copy", email: "copy@example.com" },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("refuses the same user twice in one workspace", async () => {
    const teacher = await makeWorkspace();

    await expect(
      db.membership.create({
        data: {
          userId: teacher.userId,
          workspaceId: teacher.workspaceId,
          role: "OWNER",
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });
});
