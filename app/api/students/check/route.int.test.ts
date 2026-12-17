import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import {
  MAX_CHECKED_STUDENTS,
  STUDENTS_CHECK_VERSION,
} from "@/domain/students-check";
import { db } from "@/server/db";
import { makeClass, makeStudent, makeWorkspace } from "@/test/factories";

import { POST } from "./route";

const ORIGIN = "http://localhost:3000";

/** A students check as the phone sends it, unless a test says otherwise. */
function checkRequest(
  body: unknown,
  { origin = ORIGIN }: { origin?: string | null } = {},
): NextRequest {
  const headers = new Headers({ "content-type": "application/json" });
  if (origin !== null) headers.set("origin", origin);
  return new NextRequest(`${ORIGIN}/api/students/check`, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** The check's body for these students, as the phone stored them. */
function asking(students: { id: string; signInCode: string }[]) {
  return {
    version: STUDENTS_CHECK_VERSION,
    students: students.map(({ id, signInCode }) => ({ id, code: signInCode })),
  };
}

async function aClass(): Promise<string> {
  return (await makeClass(await makeWorkspace())).id;
}

describe("POST /api/students/check", () => {
  it("answers which students still exist, without a session, with their IDs only", async () => {
    const classId = await aClass();
    const ahmad = await makeStudent(classId, { displayName: "أحمد" });
    const sara = await makeStudent(classId, { displayName: "سارة" });
    await db.student.delete({ where: { id: sara.id } });

    const response = await POST(checkRequest(asking([ahmad, sara])));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      version: STUDENTS_CHECK_VERSION,
      existing: [ahmad.id],
    });
  });

  it("counts a student only with their own code, so a new student with a deleted one's name or code isn't them", async () => {
    const classId = await aClass();
    const sami = await makeStudent(classId, {
      displayName: "سامي",
      signInCode: "48291735",
    });
    await db.student.delete({ where: { id: sami.id } });
    const newSami = await makeStudent(classId, {
      displayName: "سامي",
      signInCode: "48291735",
    });
    const other = await makeStudent(classId);

    const response = await POST(
      checkRequest(
        asking([
          sami,
          // Another student's ID with this code, and this ID with theirs.
          { id: other.id, signInCode: newSami.signInCode },
          { id: newSami.id, signInCode: other.signInCode },
        ]),
      ),
    );

    expect(await response.json()).toEqual({
      version: STUDENTS_CHECK_VERSION,
      existing: [],
    });
  });

  it("answers a check of no students", async () => {
    const response = await POST(checkRequest(asking([])));
    expect(await response.json()).toEqual({
      version: STUDENTS_CHECK_VERSION,
      existing: [],
    });
  });

  it("refuses a request from another site, or without its origin", async () => {
    const student = await makeStudent(await aClass());

    for (const origin of ["https://example.test", "null", null]) {
      expect(
        (await POST(checkRequest(asking([student]), { origin }))).status,
      ).toBe(403);
    }
  });

  it("refuses a request that isn't the check's format, or asks about too many", async () => {
    const student = await makeStudent(await aClass());
    const body = asking([student]);

    for (const refused of [
      "not json",
      {},
      { ...body, version: STUDENTS_CHECK_VERSION + 1 },
      { ...body, more: true },
      {
        ...body,
        students: [{ ...body.students[0], displayName: student.displayName }],
      },
      { ...body, students: [{ ...body.students[0], code: "4829 1735" }] },
      {
        ...body,
        students: Array.from(
          { length: MAX_CHECKED_STUDENTS + 1 },
          () => body.students[0],
        ),
      },
    ]) {
      expect((await POST(checkRequest(refused))).status).toBe(400);
    }

    const huge = JSON.stringify({ ...body, padding: "1".repeat(20_000) });
    expect((await POST(checkRequest(huge))).status).toBe(413);
  });
});
