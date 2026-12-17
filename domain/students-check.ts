// The students check's payload (ADR 015): the phone asks which of the
// students stored on it still exist, so it can remove everything of those a
// teacher deleted. Shared by the phone and `POST /api/students/check`.
//
// Each student is sent as their ID with their sign-in code, and only the two
// together count: a deleted student's first name, and very rarely their code,
// can be given to a new student. The answer holds IDs only, never a name.
// Example: Sami was deleted, and a new Sami joined the class. The phone sends
// the old Sami's ID and code; the server answers without that ID, and the
// phone removes the old Sami, whoever has his name now.

import { z } from "zod";

import { isSignInCode } from "./sign-in-code.ts";

/** The payload's format version, as for the sync. */
export const STUDENTS_CHECK_VERSION = 1;

/** The most students one request asks about. */
export const MAX_CHECKED_STUDENTS = 20;

/** A student's ID as the server makes it (a cuid2). */
const studentIdSchema = z.string().regex(/^[a-z0-9]{1,64}$/);

/** One student asked about: their ID with their sign-in code. */
export const checkedStudentSchema = z.strictObject({
  id: studentIdSchema,
  code: z.string().refine(isSignInCode),
});

export type CheckedStudent = z.infer<typeof checkedStudentSchema>;

export const studentsCheckRequestSchema = z.strictObject({
  version: z.literal(STUDENTS_CHECK_VERSION),
  students: z.array(checkedStudentSchema).max(MAX_CHECKED_STUDENTS),
});

export type StudentsCheckRequest = z.input<typeof studentsCheckRequestSchema>;

export const studentsCheckResponseSchema = z.strictObject({
  version: z.literal(STUDENTS_CHECK_VERSION),
  /** The IDs of the students asked about who still exist, with that code. */
  existing: z.array(studentIdSchema),
});

export type StudentsCheckResponse = z.infer<typeof studentsCheckResponseSchema>;
