import { randomInt } from "node:crypto";

import { newTemporaryPin } from "@/domain/pin";
import type { RandomInt } from "@/domain/random";
import { newSignInCode } from "@/domain/sign-in-code";
import { parseStudentName } from "@/domain/student-name";
import type { Teacher } from "@/server/auth/teacher";
import { db } from "@/server/db";
import { isUniqueViolation } from "@/server/db-errors";
import { hashPin } from "@/server/pin-hash";

// The students of a teacher's classes. Like every use case, these work only
// inside the signed-in teacher's workspace (ADR 006): a class or student
// from another workspace is treated exactly like one that doesn't exist.
//
// A teacher sees a student's name and sign-in code, and a temporary PIN only
// once, on the slip, when it's made. No use case returns a PIN's hash.

/** How many new codes `addStudent` tries before it gives up. */
const CODE_ATTEMPTS = 5;

/** The randomness codes and PINs come from; tests pass a fixed one. */
type Options = { random?: RandomInt };

const secureRandom: RandomInt = (max) => randomInt(max);

export type StudentSummary = {
  id: string;
  displayName: string;
  signInCode: string;
};

export type StudentDetails = StudentSummary & { classId: string };

/** What the teacher hands to the student. The PIN is shown once. */
export type Slip = {
  studentId: string;
  displayName: string;
  signInCode: string;
  temporaryPin: string;
};

export type AddStudentResult =
  | { ok: true; slip: Slip }
  | {
      ok: false;
      reason: "class-not-found" | "name-empty" | "name-too-long";
    }
  | {
      ok: false;
      reason: "name-taken";
      /** The classmate's name as shown, which can differ in spelling. */
      takenBy: string;
    };

export type ResetStudentPinResult =
  { ok: true; slip: Slip } | { ok: false; reason: "student-not-found" };

export type DeleteStudentResult =
  { ok: true } | { ok: false; reason: "student-not-found" };

const SUMMARY = { id: true, displayName: true, signInCode: true } as const;

/**
 * Adds a student to one of the teacher's classes, with a new sign-in code and
 * a temporary PIN. The name must not be in the class already, compared after
 * cleaning up its spelling (أحمد and احمد are the same name).
 */
export async function addStudent(
  teacher: Teacher,
  classId: string,
  typedName: string,
  { random = secureRandom }: Options = {},
): Promise<AddStudentResult> {
  const parsed = parseStudentName(typedName);
  if (!parsed.ok) {
    return {
      ok: false,
      reason: parsed.error === "empty" ? "name-empty" : "name-too-long",
    };
  }
  const found = await db.class.findFirst({
    where: { id: classId, workspaceId: teacher.workspaceId },
    select: { id: true },
  });
  if (!found) return { ok: false, reason: "class-not-found" };

  const temporaryPin = newTemporaryPin(random);
  const pinHash = await hashPin(temporaryPin);
  // A new code can, rarely, be another student's: then another one is made.
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    try {
      const student = await db.student.create({
        data: {
          classId: found.id,
          displayName: parsed.name,
          nameKey: parsed.key,
          signInCode: newSignInCode(random),
          pinHash,
        },
        select: SUMMARY,
      });
      return { ok: true, slip: toSlip(student, temporaryPin) };
    } catch (error) {
      if (isUniqueViolation(error, "Student_signInCode_key")) continue;
      if (isUniqueViolation(error, "Student_classId_nameKey_key")) {
        const classmate = await db.student.findUnique({
          where: {
            classId_nameKey: { classId: found.id, nameKey: parsed.key },
          },
          select: { displayName: true },
        });
        return {
          ok: false,
          reason: "name-taken",
          // The classmate may have been deleted in the meantime.
          takenBy: classmate?.displayName ?? parsed.name,
        };
      }
      throw error;
    }
  }
  // With 100 million codes, this means the random source is broken.
  throw new Error(`No free sign-in code after ${CODE_ATTEMPTS} attempts`);
}

/** The students of one of the teacher's classes, oldest first. */
export async function listStudents(
  teacher: Teacher,
  classId: string,
): Promise<StudentSummary[]> {
  return db.student.findMany({
    where: { classId, class: { workspaceId: teacher.workspaceId } },
    select: SUMMARY,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

/** One of the teacher's students, or undefined. */
export async function getStudent(
  teacher: Teacher,
  studentId: string,
): Promise<StudentDetails | undefined> {
  const found = await db.student.findFirst({
    where: { id: studentId, class: { workspaceId: teacher.workspaceId } },
    select: { ...SUMMARY, classId: true },
  });
  return found ?? undefined;
}

/**
 * Gives one of the teacher's students a new temporary PIN, which the student
 * must replace at the next sign-in. It also clears the lockout and forgets
 * the replaced temporary PIN, so typing that one is now just a wrong PIN. The
 * code doesn't change.
 */
export async function resetStudentPin(
  teacher: Teacher,
  studentId: string,
  { random = secureRandom }: Options = {},
): Promise<ResetStudentPinResult> {
  const found = await db.student.findFirst({
    where: { id: studentId, class: { workspaceId: teacher.workspaceId } },
    select: { id: true },
  });
  if (!found) return { ok: false, reason: "student-not-found" };

  const temporaryPin = newTemporaryPin(random);
  const student = await db.student.update({
    where: { id: found.id },
    data: {
      pinHash: await hashPin(temporaryPin),
      pinIsTemporary: true,
      replacedTempPinHash: null,
      failedPinAttempts: 0,
      lockedUntil: null,
    },
    select: SUMMARY,
  });
  return { ok: true, slip: toSlip(student, temporaryPin) };
}

/**
 * Deletes one of the teacher's students and everything of theirs. Every
 * table that holds a student's data references the student with a cascade,
 * so this one statement removes it all, or nothing.
 */
export async function deleteStudent(
  teacher: Teacher,
  studentId: string,
): Promise<DeleteStudentResult> {
  const { count } = await db.student.deleteMany({
    where: { id: studentId, class: { workspaceId: teacher.workspaceId } },
  });
  return count === 0
    ? { ok: false, reason: "student-not-found" }
    : { ok: true };
}

function toSlip(student: StudentSummary, temporaryPin: string): Slip {
  return {
    studentId: student.id,
    displayName: student.displayName,
    signInCode: student.signInCode,
    temporaryPin,
  };
}
