"use server";

import { refresh, revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";

import { requireTeacher } from "@/server/auth/current-teacher";
import { TEACHER_HOME, teacherClassPage } from "@/server/auth/routes";
import { createClass, newClassSchema } from "@/server/classes/classes";
import { addSubject } from "@/server/classes/subjects";

import {
  type AddSubjectFormState,
  fromContentValue,
  type NewClassField,
  type NewClassFormState,
} from "./class-forms";

// The teacher pages' Server Actions. Anyone can call one with a hand-made
// request, so each finds the teacher itself (requireTeacher), reads the form
// as untrusted input, and leaves the rules to one use case.

/** Creates a class, then opens it. A refused form comes back with its values. */
export async function createClassAction(
  _previous: NewClassFormState,
  formData: FormData,
): Promise<NewClassFormState> {
  const teacher = await requireTeacher();
  const values = {
    name: String(formData.get("name") ?? ""),
    grade: String(formData.get("grade") ?? ""),
  };
  const parsed = newClassSchema.safeParse({
    name: values.name,
    // An empty choice becomes 0, which the schema refuses.
    grade: Number(values.grade),
  });
  if (!parsed.success) {
    const errors = new Set<NewClassField>();
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (field === "name" || field === "grade") errors.add(field);
    }
    return { values, errors: [...errors] };
  }

  const { id } = await createClass(teacher, parsed.data);
  revalidatePath(TEACHER_HOME);
  redirect(teacherClassPage(id));
}

/**
 * Adds the chosen subject to a class. The class's ID is bound by the class
 * page, but it still comes from the browser: a class outside the teacher's
 * workspace gets the not-found page.
 */
export async function addSubjectAction(
  classId: string,
  _previous: AddSubjectFormState,
  formData: FormData,
): Promise<AddSubjectFormState> {
  const teacher = await requireTeacher();
  const content = fromContentValue(String(formData.get("content") ?? ""));
  if (!content) return { error: "unknown-content" };

  const result = await addSubject(teacher, classId, content);
  if (!result.ok) {
    if (result.reason === "class-not-found") notFound();
    return { error: result.reason };
  }
  refresh();
  return {};
}
