"use server";

import { refresh, revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";

import { requireTeacher } from "@/server/auth/current-teacher";
import { teacherClassPage } from "@/server/auth/routes";
import {
  addStudent,
  deleteStudent,
  resetStudentPin,
} from "@/server/students/students";

import type { AddStudentFormState, ResetPinFormState } from "./student-forms";

// The student pages' Server Actions. Like the class actions, each finds the
// teacher itself and leaves the rules to one use case. The IDs are bound by
// the pages, but they still come from the browser: a class or student outside
// the teacher's workspace gets the not-found page.

/** Adds a student to the class; the answer carries the slip, once. */
export async function addStudentAction(
  classId: string,
  _previous: AddStudentFormState,
  formData: FormData,
): Promise<AddStudentFormState> {
  const teacher = await requireTeacher();
  const name = String(formData.get("name") ?? "");

  const result = await addStudent(teacher, classId, name);
  if (!result.ok) {
    if (result.reason === "class-not-found") notFound();
    return {
      name,
      error: result.reason,
      takenBy: result.reason === "name-taken" ? result.takenBy : undefined,
    };
  }
  // The class page's list now includes the student; the form keeps its state,
  // so the slip stays on screen.
  refresh();
  return { name: "", slip: result.slip };
}

/**
 * Gives the student a new temporary PIN; the answer carries the new slip. The
 * form's previous state doesn't matter, so the action doesn't take it.
 */
export async function resetPinAction(
  studentId: string,
): Promise<ResetPinFormState> {
  const teacher = await requireTeacher();
  const result = await resetStudentPin(teacher, studentId);
  if (!result.ok) notFound();
  return { slip: result.slip };
}

/** Deletes the student, then returns to the class page. */
export async function deleteStudentAction(
  classId: string,
  studentId: string,
): Promise<void> {
  const teacher = await requireTeacher();
  const result = await deleteStudent(teacher, studentId);
  if (!result.ok) notFound();
  // Next.js may still hold the class page, hidden, with the student listed.
  revalidatePath(teacherClassPage(classId));
  redirect(teacherClassPage(classId));
}
