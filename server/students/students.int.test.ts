import { Client } from "pg";
import { describe, expect, it } from "vitest";

import type { RandomInt } from "@/domain/random";
import { studentForSession } from "@/server/auth/student-session";
import type { Teacher } from "@/server/auth/teacher";
import { db } from "@/server/db";
import { hashPin, verifyPin } from "@/server/pin-hash";
import { receiveAttempts } from "@/server/sync/attempts";
import { untilBlockedOnLock } from "@/test/db/locks";
import {
  makeAttempt,
  makeClass,
  makeStudent,
  makeStudentSession,
  makeWorkspace,
} from "@/test/factories";

import {
  addStudent,
  deleteStudent,
  getStudent,
  listStudents,
  resetStudentPin,
} from "./students";

/**
 * A fixed random source for PINs (draws below 10,000) and sign-in codes.
 * `pins` is one PIN for every draw, or a list given in turn; the `codes` are
 * given in turn.
 */
function fixedRandom(
  pins: number | readonly number[],
  ...codes: number[]
): RandomInt {
  const pinQueue = typeof pins === "number" ? undefined : [...pins];
  return (max) => {
    if (max !== 10_000) return next(codes);
    return pinQueue ? next(pinQueue) : (pins as number);
  };
}

function next(queue: number[]): number {
  const value = queue.shift();
  if (value === undefined) throw new Error("No random value left");
  return value;
}

/** A student whose PIN is their own, as after their first sign-in. */
async function studentWithOwnPin(
  teacher: Teacher,
  classId: string,
  pins: { temporary: number; own: string },
): Promise<string> {
  const added = await addStudent(teacher, classId, "ليلى", {
    random: fixedRandom(pins.temporary, 48_291_735),
  });
  if (!added.ok) throw new Error("not added");
  const student = await db.student.findUniqueOrThrow({
    where: { id: added.slip.studentId },
  });
  await db.student.update({
    where: { id: student.id },
    data: {
      pinIsTemporary: false,
      replacedTempPinHash: student.pinHash,
      pinHash: await hashPin(pins.own),
    },
  });
  return student.id;
}

async function teacherWithClass(): Promise<{
  teacher: Teacher;
  classId: string;
}> {
  const teacher = await makeWorkspace();
  return { teacher, classId: (await makeClass(teacher)).id };
}

/** Every key a use case returns, at any depth. */
function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, inner]) => [
    key,
    ...keysOf(inner),
  ]);
}

describe("addStudent", () => {
  it("adds a student with a new code and a temporary PIN, shown once on the slip", async () => {
    const { teacher, classId } = await teacherWithClass();

    const result = await addStudent(teacher, classId, "  ليلى  ", {
      random: fixedRandom(427, 48_291_735),
    });

    expect(result).toEqual({
      ok: true,
      slip: {
        studentId: expect.any(String),
        displayName: "ليلى",
        signInCode: "48291735",
        temporaryPin: "0427",
      },
    });
    const stored = await db.student.findFirstOrThrow();
    expect(stored).toMatchObject({
      classId,
      displayName: "ليلى",
      nameKey: "ليلي",
      signInCode: "48291735",
      pinIsTemporary: true,
    });
    expect(stored.pinHash).not.toContain("0427");
    expect(await verifyPin("0427", stored.pinHash)).toBe(true);
  });

  it("makes a real random code and PIN by default", async () => {
    const { teacher, classId } = await teacherWithClass();

    const result = await addStudent(teacher, classId, "ليلى");

    expect(result).toMatchObject({
      ok: true,
      slip: {
        signInCode: expect.stringMatching(/^[0-9]{8}$/),
        temporaryPin: expect.stringMatching(/^[0-9]{4}$/),
      },
    });
  });

  it("makes a new code when the first one is another student's", async () => {
    const { teacher, classId } = await teacherWithClass();
    // In another workspace: codes are unique across Darsi.
    const other = await teacherWithClass();
    await makeStudent(other.classId, { signInCode: "11111111" });

    const result = await addStudent(teacher, classId, "ليلى", {
      random: fixedRandom(427, 11_111_111, 22_222_222),
    });

    expect(result).toMatchObject({
      ok: true,
      slip: { signInCode: "22222222" },
    });
    expect(await db.student.count()).toBe(2);
  });

  it("gives up after 5 codes that are all taken", async () => {
    const { teacher, classId } = await teacherWithClass();
    await makeStudent(classId, { signInCode: "11111111" });

    await expect(
      addStudent(teacher, classId, "ليلى", {
        random: fixedRandom(427, ...Array<number>(5).fill(11_111_111)),
      }),
    ).rejects.toThrow("No free sign-in code after 5 attempts");
    expect(await db.student.count()).toBe(1);
  });

  it.each([
    ["احمد", "أحمد"],
    ["أحمد", "أحمد"],
    ["عبدالله", "عبد الله"],
    ["فايز", "فائز"],
    ["هدي", "هدى"],
  ])(
    "refuses %s when %s is in the class, and names the classmate",
    async (typed, existing) => {
      const { teacher, classId } = await teacherWithClass();
      await makeStudent(classId, { displayName: existing });

      expect(await addStudent(teacher, classId, typed)).toEqual({
        ok: false,
        reason: "name-taken",
        takenBy: existing,
      });
      expect(await db.student.count()).toBe(1);
    },
  );

  it("accepts a name another class has", async () => {
    const { teacher, classId } = await teacherWithClass();
    await makeStudent((await makeClass(teacher)).id, { displayName: "أحمد" });

    expect(await addStudent(teacher, classId, "أحمد")).toMatchObject({
      ok: true,
    });
  });

  it.each([
    ["", "name-empty"],
    ["  َ ", "name-empty"],
    ["س".repeat(31), "name-too-long"],
  ])("refuses %j (%s)", async (typed, reason) => {
    const { teacher, classId } = await teacherWithClass();

    expect(await addStudent(teacher, classId, typed)).toEqual({
      ok: false,
      reason,
    });
    expect(await db.student.count()).toBe(0);
  });

  it("refuses a class that doesn't exist", async () => {
    const { teacher } = await teacherWithClass();

    expect(await addStudent(teacher, "no-such-class", "ليلى")).toEqual({
      ok: false,
      reason: "class-not-found",
    });
  });
});

describe("listStudents", () => {
  it("lists the class's students, oldest first, with their codes", async () => {
    const { teacher, classId } = await teacherWithClass();
    const second = await makeStudent(classId, {
      displayName: "سامي",
      createdAt: new Date("2026-12-02"),
    });
    const first = await makeStudent(classId, {
      displayName: "ليلى",
      createdAt: new Date("2026-12-01"),
    });
    await makeStudent((await makeClass(teacher)).id);

    expect(await listStudents(teacher, classId)).toEqual([
      { id: first.id, displayName: "ليلى", signInCode: first.signInCode },
      { id: second.id, displayName: "سامي", signInCode: second.signInCode },
    ]);
  });

  it("is empty for a class without students, or one that doesn't exist", async () => {
    const { teacher, classId } = await teacherWithClass();

    expect(await listStudents(teacher, classId)).toEqual([]);
    expect(await listStudents(teacher, "no-such-class")).toEqual([]);
  });
});

describe("getStudent", () => {
  it("gives the student's name, code and class", async () => {
    const { teacher, classId } = await teacherWithClass();
    const student = await makeStudent(classId, { displayName: "ليلى" });

    expect(await getStudent(teacher, student.id)).toEqual({
      id: student.id,
      displayName: "ليلى",
      signInCode: student.signInCode,
      classId,
    });
  });

  it("is undefined for a student who doesn't exist", async () => {
    const { teacher } = await teacherWithClass();

    expect(await getStudent(teacher, "no-such-student")).toBeUndefined();
  });
});

describe("resetStudentPin", () => {
  it("gives a new temporary PIN, clears the lockout and keeps the code", async () => {
    const { teacher, classId } = await teacherWithClass();
    const id = await studentWithOwnPin(teacher, classId, {
      temporary: 1111,
      own: "2222",
    });
    // Then locked out.
    await db.student.update({
      where: { id },
      data: {
        failedPinAttempts: 5,
        lockedUntil: new Date("2026-12-06T12:00:00Z"),
      },
    });

    const result = await resetStudentPin(teacher, id, {
      random: fixedRandom(3333),
    });

    expect(result).toEqual({
      ok: true,
      slip: {
        studentId: id,
        displayName: "ليلى",
        signInCode: "48291735",
        temporaryPin: "3333",
      },
    });
    const stored = await db.student.findUniqueOrThrow({ where: { id } });
    expect(stored).toMatchObject({
      signInCode: "48291735",
      pinIsTemporary: true,
      replacedTempPinHash: null,
      failedPinAttempts: 0,
      lockedUntil: null,
    });
    expect(await verifyPin("3333", stored.pinHash)).toBe(true);
    expect(await verifyPin("2222", stored.pinHash)).toBe(false);
  });

  it("ends the student's open sessions, and only theirs", async () => {
    const { teacher, classId } = await teacherWithClass();
    // A reset compares the new PIN with the old one, so it needs a real hash.
    const student = await makeStudent(classId, {
      pinHash: await hashPin("1111"),
    });
    const classmate = await makeStudent(classId);
    const ended = new Date("2026-12-01T08:00:00Z");
    const now = new Date("2026-12-07T10:00:00Z");
    const phone = await makeStudentSession(student.id);
    const tablet = await makeStudentSession(student.id);
    const old = await makeStudentSession(student.id, { revokedAt: ended });
    const classmates = await makeStudentSession(classmate.id);

    await resetStudentPin(teacher, student.id, { now });

    const revokedAt = async (id: string) =>
      (await db.studentSession.findUniqueOrThrow({ where: { id } })).revokedAt;
    expect(await revokedAt(phone.id)).toEqual(now);
    expect(await revokedAt(tablet.id)).toEqual(now);
    // An ended session keeps the time it ended.
    expect(await revokedAt(old.id)).toEqual(ended);
    expect(await revokedAt(classmates.id)).toBeNull();
  });

  it("never gives the student's own PIN or the temporary PIN they replaced", async () => {
    const { teacher, classId } = await teacherWithClass();
    const id = await studentWithOwnPin(teacher, classId, {
      temporary: 1111,
      own: "2222",
    });

    const result = await resetStudentPin(teacher, id, {
      random: fixedRandom([1111, 2222, 3333]),
    });

    expect(result).toMatchObject({ ok: true, slip: { temporaryPin: "3333" } });
  });

  it("waits for a PIN being chosen at the same moment, and never gives it", async () => {
    const { teacher, classId } = await teacherWithClass();
    const added = await addStudent(teacher, classId, "ليلى", {
      random: fixedRandom(1111, 48_291_735),
    });
    if (!added.ok) throw new Error("not added");
    const id = added.slip.studentId;
    const chosen = new Client({ connectionString: process.env.DATABASE_URL });
    await chosen.connect();
    try {
      // The student's sign-in holds the row while it stores their new PIN.
      await chosen.query("begin");
      await chosen.query(`select id from "Student" where id = $1 for update`, [
        id,
      ]);

      const reset = resetStudentPin(teacher, id, {
        random: fixedRandom([2580, 3333]),
      });
      await untilBlockedOnLock();
      await chosen.query(
        `update "Student" set "pinHash" = $2, "pinIsTemporary" = false,
           "replacedTempPinHash" = "pinHash" where id = $1`,
        [id, await hashPin("2580")],
      );
      await chosen.query("commit");

      expect(await reset).toMatchObject({
        ok: true,
        slip: { temporaryPin: "3333" },
      });
    } finally {
      await chosen.end();
    }
  });

  it("gives up after 5 PINs that are all old ones", async () => {
    const { teacher, classId } = await teacherWithClass();
    const id = await studentWithOwnPin(teacher, classId, {
      temporary: 1111,
      own: "2222",
    });
    const before = await db.student.findUniqueOrThrow({ where: { id } });

    await expect(
      resetStudentPin(teacher, id, {
        random: fixedRandom([2222, 1111, 2222, 1111, 2222]),
      }),
    ).rejects.toThrow("No new temporary PIN after 5 attempts");
    expect(await db.student.findUniqueOrThrow({ where: { id } })).toEqual(
      before,
    );
  });

  it("refuses a student who doesn't exist", async () => {
    const { teacher } = await teacherWithClass();

    expect(await resetStudentPin(teacher, "no-such-student")).toEqual({
      ok: false,
      reason: "student-not-found",
    });
  });
});

describe("deleteStudent", () => {
  it("deletes the student and nothing else", async () => {
    const { teacher, classId } = await teacherWithClass();
    const student = await makeStudent(classId);
    const classmate = await makeStudent(classId);

    expect(await deleteStudent(teacher, student.id)).toEqual({ ok: true });

    expect(await db.student.findMany({ select: { id: true } })).toEqual([
      { id: classmate.id },
    ]);
    expect(await db.class.count()).toBe(1);
  });

  it("deletes the student's sessions with them", async () => {
    const { teacher, classId } = await teacherWithClass();
    const student = await makeStudent(classId);
    const classmate = await makeStudent(classId);
    await makeStudentSession(student.id);
    await makeStudentSession(student.id, { revokedAt: new Date() });
    const kept = await makeStudentSession(classmate.id);

    await deleteStudent(teacher, student.id);

    expect(await db.studentSession.findMany({ select: { id: true } })).toEqual([
      { id: kept.id },
    ]);
  });

  it("deletes the student's answers with them", async () => {
    const { teacher, classId } = await teacherWithClass();
    const student = await makeStudent(classId);
    const classmate = await makeStudent(classId);
    const send = async (studentId: string) => {
      const { token } = await makeStudentSession(studentId);
      const signedIn = await studentForSession(token);
      const attempt = makeAttempt(studentId);
      await receiveAttempts(signedIn!, [attempt]);
      return attempt;
    };
    await send(student.id);
    const kept = await send(classmate.id);

    await deleteStudent(teacher, student.id);

    expect(await db.attempt.findMany({ select: { id: true } })).toEqual([
      { id: kept.id },
    ]);
  });

  it("refuses a student who doesn't exist, or is already deleted", async () => {
    const { teacher, classId } = await teacherWithClass();
    const student = await makeStudent(classId);
    await deleteStudent(teacher, student.id);

    expect(await deleteStudent(teacher, student.id)).toEqual({
      ok: false,
      reason: "student-not-found",
    });
  });
});

describe("what a teacher gets back", () => {
  it("never includes a PIN's hash", async () => {
    const { teacher, classId } = await teacherWithClass();
    const added = await addStudent(teacher, classId, "ليلى");
    if (!added.ok) throw new Error("not added");
    const id = added.slip.studentId;

    const results = [
      added,
      await listStudents(teacher, classId),
      await getStudent(teacher, id),
      await resetStudentPin(teacher, id),
      await deleteStudent(teacher, id),
    ];

    for (const result of results) {
      expect(keysOf(result)).not.toContain("pinHash");
      expect(keysOf(result)).not.toContain("replacedTempPinHash");
    }
  });
});
