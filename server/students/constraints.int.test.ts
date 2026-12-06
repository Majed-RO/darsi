// The rules the database keeps for students, tested by writing rows
// directly, without the use cases' own checks. The checks are written by
// hand in the migration, because Prisma can't express them.
import { describe, expect, it } from "vitest";

import { db } from "@/server/db";
import { isUniqueViolation } from "@/server/db-errors";
import { makeClass, makeStudent, makeWorkspace } from "@/test/factories";

async function aClass(): Promise<string> {
  return (await makeClass(await makeWorkspace())).id;
}

describe("Student", () => {
  it("starts with a temporary PIN and no failed attempts", async () => {
    const { id } = await makeStudent(await aClass());

    const stored = await db.student.findUniqueOrThrow({ where: { id } });
    expect(stored.pinIsTemporary).toBe(true);
    expect(stored.replacedTempPinHash).toBeNull();
    expect(stored.failedPinAttempts).toBe(0);
    expect(stored.lockedUntil).toBeNull();
  });

  it.each([
    ["1234567", "7 digits"],
    ["123456789", "9 digits"],
    ["1234 5678", "a space"],
    ["١٢٣٤٥٦٧٨", "Arabic-Indic digits"],
    ["1234567a", "a letter"],
    ["", "nothing"],
  ])("refuses the sign-in code %j (%s)", async (signInCode) => {
    const classId = await aClass();

    await expect(makeStudent(classId, { signInCode })).rejects.toThrow(
      /Student_signInCode_check/,
    );
    expect(await db.student.count()).toBe(0);
  });

  it("accepts a sign-in code that starts with zeros", async () => {
    await makeStudent(await aClass(), { signInCode: "00000001" });

    expect(await db.student.count()).toBe(1);
  });

  it("has a sign-in code no other student has, in any workspace", async () => {
    await makeStudent(await aClass(), { signInCode: "48291735" });

    const error = await makeStudent(await aClass(), {
      signInCode: "48291735",
    }).catch((e) => e);

    expect(isUniqueViolation(error)).toBe(true);
    expect(await db.student.count()).toBe(1);
  });

  it("has a name no other student in the class has, after cleaning up its spelling", async () => {
    const classId = await aClass();
    await makeStudent(classId, { displayName: "أحمد" });

    const error = await makeStudent(classId, { displayName: "احمد" }).catch(
      (e) => e,
    );

    expect(isUniqueViolation(error)).toBe(true);
    // The same name in another class is fine.
    await makeStudent(await aClass(), { displayName: "أحمد" });
    expect(await db.student.count()).toBe(2);
  });

  it("refuses an empty name key", async () => {
    const classId = await aClass();

    await expect(makeStudent(classId, { nameKey: "" })).rejects.toThrow(
      /Student_nameKey_check/,
    );
    expect(await db.student.count()).toBe(0);
  });

  it("refuses a negative number of failed PIN attempts", async () => {
    const classId = await aClass();

    await expect(
      makeStudent(classId, { failedPinAttempts: -1 }),
    ).rejects.toThrow(/Student_failedPinAttempts_check/);
    expect(await db.student.count()).toBe(0);
  });

  it("goes when its class is deleted", async () => {
    const classId = await aClass();
    await makeStudent(classId);
    const other = await makeStudent(await aClass());

    await db.class.delete({ where: { id: classId } });

    expect(await db.student.findMany({ select: { id: true } })).toEqual([
      { id: other.id },
    ]);
  });
});
