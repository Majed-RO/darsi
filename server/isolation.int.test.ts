// Tenant isolation (ADR 006). For every use case, a teacher from workspace B
// working with workspace A's IDs gets "not found", and A's data doesn't
// change. The guard at the end finds every use case in server/ and fails if
// one has no case here, so a new use case can't ship without one.
import { globSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { studentForSession } from "@/server/auth/student-session";
import type { Teacher } from "@/server/auth/teacher";
import { db } from "@/server/db";
import {
  makeAttempt,
  makeClass,
  makeStudent,
  makeStudentSession,
  makeSubject,
  makeWorkspace,
} from "@/test/factories";

import { createClass, getClass, listClasses } from "./classes/classes";
import { addSubject } from "./classes/subjects";
import {
  addStudent,
  deleteStudent,
  getStudent,
  listStudents,
  resetStudentPin,
} from "./students/students";
import { pullAttempts, receiveAttempts } from "./sync/attempts";

/** Runs with two workspaces: `a` owns the data, `b` tries to reach it. */
type IsolationCase = (a: Teacher, b: Teacher) => Promise<void>;

/** One case for each use case, named after it. */
const cases: Record<string, IsolationCase> = {
  // server/classes
  async createClass(a, b) {
    await makeClass(a, { name: "A's class" });
    const created = await createClass(b, { name: "B's class", grade: 5 });
    expect(await listClasses(a)).toEqual([
      expect.objectContaining({ name: "A's class" }),
    ]);
    const stored = await db.class.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(stored.workspaceId).toBe(b.workspaceId);
  },
  async listClasses(a, b) {
    await makeClass(a);
    expect(await listClasses(b)).toEqual([]);
  },
  async getClass(a, b) {
    const aClass = await makeClass(a);
    await makeSubject(a, aClass.id);
    expect(await getClass(b, aClass.id)).toBeUndefined();
  },
  async addSubject(a, b) {
    const aClass = await makeClass(a);
    expect(
      await addSubject(b, aClass.id, {
        contentCurriculum: "palestine",
        contentSubject: "math",
        contentGrade: 7,
      }),
    ).toEqual({ ok: false, reason: "class-not-found" });
    expect(await db.subject.count()).toBe(0);
  },

  // server/students
  async addStudent(a, b) {
    const aClass = await makeClass(a);
    expect(await addStudent(b, aClass.id, "ليلى")).toEqual({
      ok: false,
      reason: "class-not-found",
    });
    expect(await db.student.count()).toBe(0);
  },
  async listStudents(a, b) {
    const aClass = await makeClass(a);
    await makeStudent(aClass.id);
    expect(await listStudents(b, aClass.id)).toEqual([]);
  },
  async getStudent(a, b) {
    const student = await makeStudent((await makeClass(a)).id);
    expect(await getStudent(b, student.id)).toBeUndefined();
  },
  async resetStudentPin(a, b) {
    const student = await makeStudent((await makeClass(a)).id);
    const session = await makeStudentSession(student.id);
    const before = await db.student.findUniqueOrThrow({
      where: { id: student.id },
    });
    expect(await resetStudentPin(b, student.id)).toEqual({
      ok: false,
      reason: "student-not-found",
    });
    expect(
      await db.student.findUniqueOrThrow({ where: { id: student.id } }),
    ).toEqual(before);
    // The student stays signed in.
    const stored = await db.studentSession.findUniqueOrThrow({
      where: { id: session.id },
    });
    expect(stored.revokedAt).toBeNull();
  },
  async deleteStudent(a, b) {
    const student = await makeStudent((await makeClass(a)).id);
    expect(await deleteStudent(b, student.id)).toEqual({
      ok: false,
      reason: "student-not-found",
    });
    expect(await db.student.count()).toBe(1);
  },

  // server/sync: a student acts for themselves only. B's student, signed in,
  // sends an answer naming A's student.
  async receiveAttempts(a, b) {
    const aStudent = await makeStudent((await makeClass(a)).id);
    const bStudent = await makeStudent((await makeClass(b)).id);
    const signedIn = await studentForSession(
      (await makeStudentSession(bStudent.id)).token,
    );
    expect(
      await receiveAttempts(signedIn!, [makeAttempt(aStudent.id)]),
    ).toEqual({ ok: false, reason: "other-student" });
    expect(await db.attempt.count()).toBe(0);
  },
  // A's student has answers; B's student, signed in, gets none of them.
  async pullAttempts(a, b) {
    const aStudent = await makeStudent((await makeClass(a)).id);
    const aSignedIn = await studentForSession(
      (await makeStudentSession(aStudent.id)).token,
    );
    await receiveAttempts(aSignedIn!, [makeAttempt(aStudent.id)]);
    const bStudent = await makeStudent((await makeClass(b)).id);
    const bSignedIn = await studentForSession(
      (await makeStudentSession(bStudent.id)).token,
    );
    expect(await pullAttempts(bSignedIn!, null)).toEqual({
      pulled: [],
      next: null,
      more: false,
      count: 0,
    });
  },
};

describe("tenant isolation", () => {
  for (const [name, check] of Object.entries(cases)) {
    it(`${name}: a teacher can't reach another workspace's data`, async () => {
      await check(await makeWorkspace(), await makeWorkspace());
    });
  }
});

const SERVER = fileURLToPath(new URL(".", import.meta.url));

/**
 * The names of the use cases: every function exported by a feature folder
 * of server/ (server/<feature>/). Helpers stay unexported, or live outside
 * the feature folders. server/auth/ is left out: it finds who is signed in,
 * the teacher from Clerk's session and the student from their sign-in code
 * and PIN or their session's token, and takes no ID from the browser.
 */
async function findUseCases(): Promise<string[]> {
  const files = globSync("*/**/*.ts", { cwd: SERVER }).filter(
    (file) => !file.startsWith("auth/") && !file.endsWith(".test.ts"),
  );
  const names: string[] = [];
  for (const file of files) {
    const exported: Record<string, unknown> = await import(join(SERVER, file));
    for (const [name, value] of Object.entries(exported)) {
      if (typeof value === "function") names.push(name);
    }
  }
  return names;
}

describe("the isolation guard", () => {
  it("finds an isolation case for every use case in server/", async () => {
    const useCases = await findUseCases();
    // The search itself works, and no two use cases share a name.
    expect(useCases).toContain("createClass");
    expect(new Set(useCases).size).toBe(useCases.length);

    const missing = useCases.filter((name) => !(name in cases));
    expect(missing, "use cases without an isolation case").toEqual([]);
    const extra = Object.keys(cases).filter((name) => !useCases.includes(name));
    expect(extra, "isolation cases for use cases that don't exist").toEqual([]);
  });
});
