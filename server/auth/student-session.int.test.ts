import { describe, expect, it } from "vitest";

import { db } from "@/server/db";
import { isUniqueViolation } from "@/server/db-errors";
import { deleteStudent } from "@/server/students/students";
import {
  makeClass,
  makeStudent,
  makeStudentSession,
  makeSubject,
  makeWorkspace,
} from "@/test/factories";

import { hashSessionToken, newSessionToken } from "./session-token";
import { endStudentSession, studentForSession } from "./student-session";

const NOW = new Date("2026-12-07T10:00:00Z");
const LATER = new Date("2026-12-08T10:00:00Z");

async function aStudent() {
  const teacher = await makeWorkspace();
  const { id: classId } = await makeClass(teacher, { name: "7A" });
  const student = await makeStudent(classId, { displayName: "ليلى" });
  return { teacher, classId, ...student };
}

describe("studentForSession", () => {
  it("finds the student of an open session", async () => {
    const student = await aStudent();
    const { token } = await makeStudentSession(student.id, {
      createdAt: NOW,
      expiresAt: LATER,
    });

    expect(await studentForSession(token, { now: NOW })).toEqual({
      kind: "student",
      studentId: student.id,
      displayName: "ليلى",
      signInCode: student.signInCode,
      className: "7A",
      subjects: [],
    });
  });

  it("gives the content of the class's subjects, in the class's order", async () => {
    const student = await aStudent();
    await makeSubject(student.teacher, student.classId, {
      contentSubject: "science",
      position: 1,
    });
    await makeSubject(student.teacher, student.classId, { position: 0 });
    const { token } = await makeStudentSession(student.id);

    expect((await studentForSession(token))?.subjects).toEqual([
      { curriculum: "palestine", subject: "math", grade: 7 },
      { curriculum: "palestine", subject: "science", grade: 7 },
    ]);
  });

  it("finds nothing for a token that was never given", async () => {
    await aStudent();

    expect(await studentForSession(newSessionToken())).toBeUndefined();
  });

  it("finds nothing from the stored hash itself", async () => {
    const student = await aStudent();
    const { token } = await makeStudentSession(student.id);

    expect(await studentForSession(hashSessionToken(token))).toBeUndefined();
  });

  it("ends at exactly the session's expiry", async () => {
    const student = await aStudent();
    const { token } = await makeStudentSession(student.id, {
      createdAt: NOW,
      expiresAt: LATER,
    });

    const justBefore = new Date(LATER.getTime() - 1);
    expect(await studentForSession(token, { now: justBefore })).toBeDefined();
    expect(await studentForSession(token, { now: LATER })).toBeUndefined();
  });

  it("finds nothing once the session is ended", async () => {
    const student = await aStudent();
    const { token } = await makeStudentSession(student.id);

    await endStudentSession(token);

    expect(await studentForSession(token)).toBeUndefined();
  });

  it("finds nothing once the student is deleted", async () => {
    const student = await aStudent();
    const { token } = await makeStudentSession(student.id);

    await deleteStudent(student.teacher, student.id);

    expect(await studentForSession(token)).toBeUndefined();
  });
});

describe("endStudentSession", () => {
  it("ends only that session, and keeps the time it first ended", async () => {
    const student = await aStudent();
    const phone = await makeStudentSession(student.id);
    const tablet = await makeStudentSession(student.id);

    await endStudentSession(phone.token, { now: NOW });
    await endStudentSession(phone.token, { now: LATER });

    const revokedAt = async (id: string) =>
      (await db.studentSession.findUniqueOrThrow({ where: { id } })).revokedAt;
    expect(await revokedAt(phone.id)).toEqual(NOW);
    expect(await revokedAt(tablet.id)).toBeNull();
  });

  it("does nothing for an unknown token", async () => {
    await expect(endStudentSession(newSessionToken())).resolves.toBeUndefined();
  });
});

// The checks the migration adds by hand, tested by writing rows directly.
// Every row gives its own `createdAt`: the database's default is the time of
// the run, which would be after LATER from that day on.
describe("StudentSession", () => {
  it("refuses a token hash that isn't a SHA-256 hash in hex", async () => {
    const student = await aStudent();

    for (const tokenHash of [newSessionToken(), "ABC", "a".repeat(63)]) {
      await expect(
        db.studentSession.create({
          data: {
            studentId: student.id,
            tokenHash,
            createdAt: NOW,
            expiresAt: LATER,
          },
        }),
      ).rejects.toThrow(/StudentSession_tokenHash_check/);
    }
    expect(await db.studentSession.count()).toBe(0);
  });

  it("refuses a session that ends before it starts", async () => {
    const student = await aStudent();

    await expect(
      db.studentSession.create({
        data: {
          studentId: student.id,
          tokenHash: hashSessionToken(newSessionToken()),
          createdAt: LATER,
          expiresAt: NOW,
        },
      }),
    ).rejects.toThrow(/StudentSession_expiresAt_check/);
  });

  it("has a token hash no other session has", async () => {
    const student = await aStudent();
    const tokenHash = hashSessionToken(newSessionToken());
    const data = {
      studentId: student.id,
      tokenHash,
      createdAt: NOW,
      expiresAt: LATER,
    };
    await db.studentSession.create({ data });

    const error = await db.studentSession.create({ data }).catch((e) => e);

    expect(isUniqueViolation(error, "StudentSession_tokenHash_key")).toBe(true);
  });
});
