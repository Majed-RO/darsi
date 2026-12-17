import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import type { Attempt } from "@/domain/attempt";
import {
  FIRST_SYNC_VERSION,
  MAX_SYNC_BATCH,
  type PullPosition,
  SYNC_VERSION,
  type SyncResponse,
} from "@/domain/sync";
import { STUDENT_SESSION_COOKIE } from "@/server/auth/student-cookie";
import { db } from "@/server/db";
import {
  makeAttempt,
  makeClass,
  makeStudent,
  makeStudentSession,
  makeSubject,
  makeWorkspace,
} from "@/test/factories";

import { POST } from "./route";

const ORIGIN = "http://localhost:3000";

/** A sync request as the practice app sends it, unless a test says otherwise. */
function syncRequest(
  body: unknown,
  { token, origin = ORIGIN }: { token?: string; origin?: string | null } = {},
): NextRequest {
  const headers = new Headers({ "content-type": "application/json" });
  if (origin !== null) headers.set("origin", origin);
  if (token !== undefined) {
    headers.set("cookie", `${STUDENT_SESSION_COOKIE}=${token}`);
  }
  return new NextRequest(`${ORIGIN}/api/sync`, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** A student in a class with the sample's math, and their session's token. */
async function student(
  session: { expiresAt?: Date; revokedAt?: Date } = {},
): Promise<{ id: string; token: string }> {
  const teacher = await makeWorkspace();
  const { id: classId } = await makeClass(teacher);
  await makeSubject(teacher, classId);
  const { id } = await makeStudent(classId);
  // Started two days ago, so an expired session can end before now.
  const { token } = await makeStudentSession(id, {
    createdAt: new Date(Date.now() - 2 * 86_400_000),
    expiresAt: new Date(Date.now() + 86_400_000),
    ...session,
  });
  return { id, token };
}

/** A request in the current format, its page starting after `after`. */
function current(attempts: Attempt[], after: PullPosition | null = null) {
  return { version: SYNC_VERSION, attempts, after };
}

const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };

describe("POST /api/sync", () => {
  it("stores the answers and says which it has, with the student's subjects and answers", async () => {
    const { id, token } = await student();
    const attempts = [makeAttempt(id), makeAttempt(id)];

    const response = await POST(syncRequest(current(attempts), { token }));

    expect(response.status).toBe(200);
    const answer = (await response.json()) as SyncResponse;
    // Stored by one statement, so received at the same time: by ID.
    const inOrder = [...attempts].sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(answer).toEqual({
      version: SYNC_VERSION,
      studentId: id,
      stored: expect.arrayContaining(attempts.map((a) => a.id)),
      subjects: [MATH_7],
      pulled: inOrder.map((attempt) => ({
        attempt,
        receivedAt: expect.any(String),
      })),
      next: { receivedAt: answer.pulled[1]?.receivedAt, id: inOrder[1]!.id },
      more: false,
      count: 2,
    });
    expect(answer.stored).toHaveLength(2);
    expect(await db.attempt.count()).toBe(2);
  });

  it("answers a request with no answers with the student's subjects and answers", async () => {
    const { id, token } = await student();
    const earlier = makeAttempt(id);
    await POST(syncRequest(current([earlier]), { token }));

    const response = await POST(syncRequest(current([]), { token }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      version: SYNC_VERSION,
      studentId: id,
      stored: [],
      subjects: [MATH_7],
      pulled: [{ attempt: earlier, receivedAt: expect.any(String) }],
      next: { receivedAt: expect.any(String), id: earlier.id },
      more: false,
      count: 1,
    });
  });

  it("brings the answers after the request's place", async () => {
    const { id, token } = await student();
    const first = makeAttempt(id);
    const firstAnswer = (await (
      await POST(syncRequest(current([first]), { token }))
    ).json()) as SyncResponse;
    const place = {
      receivedAt: firstAnswer.pulled[0]!.receivedAt,
      id: first.id,
    };
    const second = makeAttempt(id);
    // Received a few milliseconds later: the time is kept to the millisecond.
    await new Promise((resolve) => setTimeout(resolve, 5));

    const answer = (await (
      await POST(syncRequest(current([second], place), { token }))
    ).json()) as SyncResponse;

    expect(answer.pulled.map(({ attempt }) => attempt.id)).toEqual([second.id]);
    expect(answer.count).toBe(2);
  });

  it("still takes a request in the first format, answering in that format", async () => {
    const { id, token } = await student();
    const attempt = makeAttempt(id);

    const response = await POST(
      syncRequest(
        { version: FIRST_SYNC_VERSION, attempts: [attempt] },
        { token },
      ),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      version: FIRST_SYNC_VERSION,
      stored: [attempt.id],
      subjects: [MATH_7],
    });
    expect(await db.attempt.count()).toBe(1);
  });

  it("answers 401 without an open session, and stores nothing", async () => {
    const { id } = await student();
    const body = current([makeAttempt(id)]);
    const expired = await student({ expiresAt: new Date(Date.now() - 1000) });
    const revoked = await student({ revokedAt: new Date() });
    const deleted = await student();
    await db.student.delete({ where: { id: deleted.id } });

    for (const token of [
      undefined,
      "not-a-token",
      expired.token,
      revoked.token,
      deleted.token,
    ]) {
      expect((await POST(syncRequest(body, { token }))).status).toBe(401);
    }
    expect(await db.attempt.count()).toBe(0);
  });

  it("refuses a request from another site, or without its origin", async () => {
    const { id, token } = await student();
    const body = current([makeAttempt(id)]);

    for (const origin of ["https://example.test", "null", null]) {
      expect((await POST(syncRequest(body, { token, origin }))).status).toBe(
        403,
      );
    }
    expect(await db.attempt.count()).toBe(0);
  });

  it("refuses a request that isn't the payload's format, storing nothing", async () => {
    const { id, token } = await student();
    const attempt = makeAttempt(id);
    const tooMany = Array.from({ length: MAX_SYNC_BATCH + 1 }, () =>
      makeAttempt(id),
    );

    for (const body of [
      "not json",
      {},
      current(tooMany),
      { ...current([attempt]), version: SYNC_VERSION + 1 },
      { ...current([attempt]), more: true },
      current([{ ...attempt, tryNumber: 3 }]),
      // The current format without its place, or with one it can't read.
      { version: SYNC_VERSION, attempts: [attempt] },
      current([attempt], { receivedAt: "yesterday", id: "" }),
      current([attempt], { receivedAt: new Date().toISOString(), id: "1" }),
      // The first format with a place.
      { version: FIRST_SYNC_VERSION, attempts: [attempt], after: null },
      // Values the database couldn't store.
      current([{ ...attempt, answer: "1\0" }]),
      current([{ ...attempt, templateVersion: 2 ** 31 }]),
    ]) {
      expect((await POST(syncRequest(body, { token }))).status).toBe(400);
    }
    expect(await db.attempt.count()).toBe(0);
  });

  it("accepts a full batch, and refuses a body far larger than one", async () => {
    const { id, token } = await student();
    const full = Array.from({ length: MAX_SYNC_BATCH }, () => makeAttempt(id));

    const response = await POST(syncRequest(current(full), { token }));
    expect(response.status).toBe(200);
    expect((await response.json()).stored).toHaveLength(MAX_SYNC_BATCH);

    const huge = JSON.stringify(
      current([{ ...makeAttempt(id), answer: "1".repeat(300_000) }]),
    );
    expect((await POST(syncRequest(huge, { token }))).status).toBe(413);
  });

  it("refuses a batch with another student's answer, storing none of it", async () => {
    const { id, token } = await student();
    const other = await student();

    const response = await POST(
      syncRequest(current([makeAttempt(id), makeAttempt(other.id)]), {
        token,
      }),
    );

    expect(response.status).toBe(403);
    expect(await db.attempt.count()).toBe(0);
  });
});
