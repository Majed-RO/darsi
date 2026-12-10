import { describe, expect, it } from "vitest";

import { LOCKOUT_MINUTES } from "@/domain/pin";
import type { RandomInt } from "@/domain/random";
import { db } from "@/server/db";
import { hashPin, verifyPin } from "@/server/pin-hash";
import { resetStudentPin } from "@/server/students/students";
import {
  makeClass,
  makeStudent,
  makeSubject,
  makeWorkspace,
} from "@/test/factories";

import { hashSessionToken } from "./session-token";
import { SESSION_DAYS } from "./student-session";
import {
  chooseStudentPin,
  findStudentByCode,
  signInStudent,
} from "./student-sign-in";

const NOW = new Date("2026-12-07T10:00:00Z");
const CODE = "48291735";
const TEMPORARY = "4821";
const OWN = "2580";

function minutesAfter(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

/** A student named ليلى in class "7A" (math, grade 7), with code 48291735. */
async function aStudent(
  pin: { temporary: string } | { own: string; replacedTemporary?: string },
  overrides: { failedPinAttempts?: number; lockedUntil?: Date } = {},
) {
  const teacher = await makeWorkspace();
  const { id: classId } = await makeClass(teacher, { name: "7A" });
  await makeSubject(teacher, classId);
  const isTemporary = "temporary" in pin;
  const student = await makeStudent(classId, {
    displayName: "ليلى",
    signInCode: CODE,
    pinHash: await hashPin(isTemporary ? pin.temporary : pin.own),
    pinIsTemporary: isTemporary,
    replacedTempPinHash:
      !isTemporary && pin.replacedTemporary
        ? await hashPin(pin.replacedTemporary)
        : undefined,
    ...overrides,
  });
  return { teacher, ...student };
}

async function stored(id: string) {
  return db.student.findUniqueOrThrow({ where: { id } });
}

/** `count` wrong PINs in a row. */
async function wrongPins(count: number, now = NOW): Promise<void> {
  for (let i = 0; i < count; i++) await signInStudent(CODE, "9999", { now });
}

describe("findStudentByCode", () => {
  it("gives the student's first name, and nothing else", async () => {
    await aStudent({ temporary: TEMPORARY });

    expect(await findStudentByCode(CODE)).toEqual({
      status: "found",
      displayName: "ليلى",
    });
  });

  it("reads a code typed in any digit script, with spaces", async () => {
    await aStudent({ temporary: TEMPORARY });

    expect(await findStudentByCode("٤٨٢٩ ١٧٣٥")).toMatchObject({
      status: "found",
    });
  });

  it.each(["48291736", "4829173", "", "abcdefgh"])(
    "reveals nothing for %j",
    async (typed) => {
      await aStudent({ temporary: TEMPORARY });

      expect(await findStudentByCode(typed)).toEqual({
        status: "unknown-code",
      });
    },
  );
});

describe("signInStudent", () => {
  it("starts a session with the student's own PIN", async () => {
    const student = await aStudent({ own: OWN });

    const result = await signInStudent(CODE, OWN, { now: NOW });

    if (result.status !== "signed-in") throw new Error(result.status);
    expect(result.student).toEqual({
      kind: "student",
      studentId: student.id,
      displayName: "ليلى",
      signInCode: CODE,
      className: "7A",
      subjects: [{ curriculum: "palestine", subject: "math", grade: 7 }],
    });
    const expiresAt = new Date(NOW.getTime() + SESSION_DAYS * 86_400_000);
    expect(result.session.expiresAt).toEqual(expiresAt);
    // Only the token's hash is stored.
    const sessions = await db.studentSession.findMany();
    expect(sessions).toEqual([
      expect.objectContaining({
        studentId: student.id,
        tokenHash: hashSessionToken(result.session.token),
        createdAt: NOW,
        expiresAt,
        revokedAt: null,
      }),
    ]);
    expect(JSON.stringify(sessions)).not.toContain(result.session.token);
  });

  it("reads a PIN typed in Arabic-Indic digits", async () => {
    await aStudent({ own: OWN });

    expect(await signInStudent(CODE, "٢٥٨٠")).toMatchObject({
      status: "signed-in",
    });
  });

  it("asks for a new PIN after a temporary one, with no session yet", async () => {
    await aStudent({ temporary: TEMPORARY });

    expect(await signInStudent(CODE, TEMPORARY)).toEqual({
      status: "choose-pin",
    });
    expect(await db.studentSession.count()).toBe(0);
  });

  it("refuses an unknown code", async () => {
    await aStudent({ own: OWN });

    expect(await signInStudent("11112222", OWN)).toEqual({
      status: "unknown-code",
    });
  });

  it("refuses something that isn't a PIN without counting it", async () => {
    const student = await aStudent({ own: OWN });

    expect(await signInStudent(CODE, "12")).toEqual({ status: "not-a-pin" });
    expect((await stored(student.id)).failedPinAttempts).toBe(0);
  });

  it("counts wrong PINs, telling the tries left from the 3rd", async () => {
    const student = await aStudent({ own: OWN });

    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push(await signInStudent(CODE, "9999", { now: NOW }));
    }

    expect(results).toEqual([
      { status: "wrong-pin", triesLeft: undefined },
      { status: "wrong-pin", triesLeft: undefined },
      { status: "wrong-pin", triesLeft: 2 },
      { status: "wrong-pin", triesLeft: 1 },
    ]);
    expect((await stored(student.id)).failedPinAttempts).toBe(4);
    expect(await db.studentSession.count()).toBe(0);
  });

  it("locks the student out for 15 minutes at the 5th wrong PIN", async () => {
    const student = await aStudent({ own: OWN });
    await wrongPins(4);

    expect(await signInStudent(CODE, "9999", { now: NOW })).toEqual({
      status: "locked",
      minutesLeft: LOCKOUT_MINUTES,
    });
    expect((await stored(student.id)).lockedUntil).toEqual(
      minutesAfter(NOW, LOCKOUT_MINUTES),
    );
  });

  it("refuses even the right PIN during a lockout, without counting", async () => {
    const student = await aStudent({ own: OWN });
    await wrongPins(5);
    const before = await stored(student.id);

    const later = minutesAfter(NOW, 10);
    expect(await signInStudent(CODE, OWN, { now: later })).toEqual({
      status: "locked",
      minutesLeft: 5,
    });
    expect(await signInStudent(CODE, "9999", { now: later })).toEqual({
      status: "locked",
      minutesLeft: 5,
    });
    expect(await stored(student.id)).toEqual(before);
    expect(await db.studentSession.count()).toBe(0);
  });

  it("lets the student in at exactly the end of the lockout", async () => {
    const student = await aStudent({ own: OWN });
    await wrongPins(5);

    const end = minutesAfter(NOW, LOCKOUT_MINUTES);
    expect(await signInStudent(CODE, OWN, { now: end })).toMatchObject({
      status: "signed-in",
    });
    expect(await stored(student.id)).toMatchObject({
      failedPinAttempts: 0,
      lockedUntil: null,
    });
  });

  it("starts the count again after the right PIN", async () => {
    const student = await aStudent({ own: OWN });
    await wrongPins(3);

    await signInStudent(CODE, OWN, { now: NOW });

    expect((await stored(student.id)).failedPinAttempts).toBe(0);
  });

  it("counts every wrong PIN when several arrive at once", async () => {
    const student = await aStudent({ own: OWN });

    await Promise.all(
      Array.from({ length: 4 }, () =>
        signInStudent(CODE, "9999", { now: NOW }),
      ),
    );

    expect((await stored(student.id)).failedPinAttempts).toBe(4);
  });

  it("tells the student a replaced temporary PIN was already replaced, without counting it", async () => {
    const student = await aStudent({ own: OWN, replacedTemporary: TEMPORARY });

    expect(await signInStudent(CODE, TEMPORARY)).toEqual({
      status: "already-replaced",
    });
    expect((await stored(student.id)).failedPinAttempts).toBe(0);
    expect(await db.studentSession.count()).toBe(0);
  });

  it("treats the replaced temporary PIN as just wrong after a reset", async () => {
    const student = await aStudent({ own: OWN, replacedTemporary: TEMPORARY });
    const newTemporary: RandomInt = () => 3333;
    await resetStudentPin(student.teacher, student.id, {
      random: newTemporary,
    });

    expect(await signInStudent(CODE, TEMPORARY)).toEqual({
      status: "wrong-pin",
      triesLeft: undefined,
    });
    expect(await signInStudent(CODE, "3333")).toEqual({
      status: "choose-pin",
    });
  });
});

describe("chooseStudentPin", () => {
  it("replaces the temporary PIN and starts a session", async () => {
    const student = await aStudent({ temporary: TEMPORARY });

    const result = await chooseStudentPin(CODE, TEMPORARY, OWN, { now: NOW });

    expect(result).toMatchObject({
      status: "signed-in",
      student: { studentId: student.id },
    });
    const after = await stored(student.id);
    expect(after.pinIsTemporary).toBe(false);
    expect(await verifyPin(OWN, after.pinHash)).toBe(true);
    expect(await verifyPin(TEMPORARY, after.replacedTempPinHash!)).toBe(true);
    expect(await db.studentSession.count()).toBe(1);
  });

  it("then lets the student in with their own PIN only", async () => {
    await aStudent({ temporary: TEMPORARY });
    await chooseStudentPin(CODE, TEMPORARY, OWN);

    expect(await signInStudent(CODE, OWN)).toMatchObject({
      status: "signed-in",
    });
    expect(await signInStudent(CODE, TEMPORARY)).toEqual({
      status: "already-replaced",
    });
  });

  it.each([
    [TEMPORARY, "same-as-temporary"],
    ["٤٨٢١", "same-as-temporary"],
    ["1234", "easy"],
    ["7777", "easy"],
    ["12", "not-a-pin"],
  ])(
    "refuses the new PIN %j (%s) and changes nothing",
    async (newPin, error) => {
      const student = await aStudent({ temporary: TEMPORARY });
      const before = await stored(student.id);

      expect(await chooseStudentPin(CODE, TEMPORARY, newPin)).toEqual({
        status: "new-pin-refused",
        error,
      });
      expect(await stored(student.id)).toEqual(before);
      expect(await db.studentSession.count()).toBe(0);
    },
  );

  it("counts a wrong temporary PIN, and changes nothing else", async () => {
    const student = await aStudent({ temporary: TEMPORARY });

    expect(await chooseStudentPin(CODE, "9999", OWN)).toEqual({
      status: "wrong-pin",
      triesLeft: undefined,
    });
    const after = await stored(student.id);
    expect(after).toMatchObject({ pinIsTemporary: true, failedPinAttempts: 1 });
    expect(await verifyPin(TEMPORARY, after.pinHash)).toBe(true);
  });

  it("refuses during a lockout", async () => {
    const student = await aStudent(
      { temporary: TEMPORARY },
      { lockedUntil: minutesAfter(NOW, 3) },
    );

    expect(await chooseStudentPin(CODE, TEMPORARY, OWN, { now: NOW })).toEqual({
      status: "locked",
      minutesLeft: 3,
    });
    expect((await stored(student.id)).pinIsTemporary).toBe(true);
  });

  it("signs the student in when the same choice comes again, its answer lost", async () => {
    const student = await aStudent({ temporary: TEMPORARY });
    await chooseStudentPin(CODE, TEMPORARY, OWN);
    // A wrong PIN since, so the count must start again.
    await signInStudent(CODE, "9999");

    expect(await chooseStudentPin(CODE, TEMPORARY, OWN)).toMatchObject({
      status: "signed-in",
      student: { studentId: student.id },
    });
    const after = await stored(student.id);
    expect(after.failedPinAttempts).toBe(0);
    expect(await verifyPin(OWN, after.pinHash)).toBe(true);
    expect(await db.studentSession.count()).toBe(2);
  });

  it("counts another new PIN sent with the replaced temporary PIN as a wrong guess", async () => {
    const student = await aStudent({ temporary: TEMPORARY });
    await chooseStudentPin(CODE, TEMPORARY, OWN);

    expect(await chooseStudentPin(CODE, TEMPORARY, "1357")).toEqual({
      status: "already-replaced",
    });
    const after = await stored(student.id);
    expect(after.failedPinAttempts).toBe(1);
    expect(await verifyPin(OWN, after.pinHash)).toBe(true);
    expect(await db.studentSession.count()).toBe(1);
  });

  it("locks the student out at the 5th wrong guess sent with the replaced temporary PIN", async () => {
    await aStudent({ temporary: TEMPORARY });
    await chooseStudentPin(CODE, TEMPORARY, OWN, { now: NOW });
    for (const guess of ["1357", "2468", "3579", "1470"]) {
      await chooseStudentPin(CODE, TEMPORARY, guess, { now: NOW });
    }

    expect(
      await chooseStudentPin(CODE, TEMPORARY, "3690", { now: NOW }),
    ).toEqual({ status: "locked", minutesLeft: LOCKOUT_MINUTES });
    // The right PIN waits for the lockout's end too.
    expect(await chooseStudentPin(CODE, TEMPORARY, OWN, { now: NOW })).toEqual({
      status: "locked",
      minutesLeft: LOCKOUT_MINUTES,
    });
    expect(await db.studentSession.count()).toBe(1);
  });

  it("signs in with the same choice after 4 wrong guesses, before any lockout", async () => {
    const student = await aStudent({ temporary: TEMPORARY });
    await chooseStudentPin(CODE, TEMPORARY, OWN, { now: NOW });
    for (const guess of ["1357", "2468", "3579", "1470"]) {
      await chooseStudentPin(CODE, TEMPORARY, guess, { now: NOW });
    }

    expect(
      await chooseStudentPin(CODE, TEMPORARY, OWN, { now: NOW }),
    ).toMatchObject({ status: "signed-in" });
    expect((await stored(student.id)).failedPinAttempts).toBe(0);
  });

  it("refuses when the student already has their own PIN", async () => {
    const student = await aStudent({ own: OWN });

    expect(await chooseStudentPin(CODE, OWN, "1357")).toEqual({
      status: "already-replaced",
    });
    expect(await verifyPin(OWN, (await stored(student.id)).pinHash)).toBe(true);
  });

  it("lets only one of two requests at the same moment use a temporary PIN", async () => {
    const student = await aStudent({ temporary: TEMPORARY });

    const results = await Promise.all([
      chooseStudentPin(CODE, TEMPORARY, "1357"),
      chooseStudentPin(CODE, TEMPORARY, "2468"),
    ]);

    const statuses = results.map((result) => result.status).sort();
    expect(statuses).toEqual(["already-replaced", "signed-in"]);
    expect(await db.studentSession.count()).toBe(1);
    // The PIN is the winner's.
    const winner = results[0]!.status === "signed-in" ? "1357" : "2468";
    expect(await verifyPin(winner, (await stored(student.id)).pinHash)).toBe(
      true,
    );
  });

  it("signs in both of two requests at the same moment with the same new PIN", async () => {
    // One after the other, under the row's lock: the second is the same
    // choice sent again, from someone who knows the student's PIN anyway.
    const student = await aStudent({ temporary: TEMPORARY });

    const results = await Promise.all([
      chooseStudentPin(CODE, TEMPORARY, OWN),
      chooseStudentPin(CODE, TEMPORARY, OWN),
    ]);

    expect(results.map((result) => result.status)).toEqual([
      "signed-in",
      "signed-in",
    ]);
    const after = await stored(student.id);
    expect(after.failedPinAttempts).toBe(0);
    expect(await verifyPin(OWN, after.pinHash)).toBe(true);
    expect(await db.studentSession.count()).toBe(2);
  });
});

describe("what a student gets back", () => {
  it("never includes a PIN's hash", async () => {
    await aStudent({ temporary: TEMPORARY });

    const results = [
      await findStudentByCode(CODE),
      await signInStudent(CODE, TEMPORARY),
      await signInStudent(CODE, "9999"),
      await chooseStudentPin(CODE, TEMPORARY, OWN),
      await signInStudent(CODE, OWN),
      await signInStudent(CODE, TEMPORARY),
    ];

    const text = JSON.stringify(results);
    expect(text).not.toContain("pinHash");
    expect(text).not.toContain("scrypt$");
  });
});
