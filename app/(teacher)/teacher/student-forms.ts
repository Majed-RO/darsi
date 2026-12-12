// What the student forms send to their Server Actions and get back. Kept
// apart from student-actions.ts, which may export only async functions.

import type { Slip } from "@/server/students/students";

import type { ConnectionState } from "./connection";

export type AddStudentError = "name-empty" | "name-too-long" | "name-taken";

export type AddStudentFormState = ConnectionState & {
  /** What was typed, so a refused form keeps it. */
  name: string;
  error?: AddStudentError;
  /** For "name-taken": the classmate's name as shown. */
  takenBy?: string;
  /** A new student's slip, with the temporary PIN shown once. */
  slip?: Slip;
};

export const EMPTY_ADD_STUDENT_FORM: AddStudentFormState = { name: "" };

export type ResetPinFormState = ConnectionState & { slip?: Slip };
