import { z } from "zod";

import type { Teacher } from "@/server/auth/teacher";
import { db } from "@/server/db";

import { AVAILABLE_CONTENT } from "./available-content";

// A teacher's classes. Every use case takes the signed-in teacher and works
// only inside the teacher's workspace (ADR 006): a class from another
// workspace is treated exactly like one that doesn't exist.

/** The longest class name, so that it fits on a phone's screen. */
export const CLASS_NAME_MAX_LENGTH = 40;

export const newClassSchema = z.object({
  name: z.string().trim().min(1).max(CLASS_NAME_MAX_LENGTH),
  grade: z.int().min(1).max(12),
});

export type NewClass = z.infer<typeof newClassSchema>;

export type ClassSummary = { id: string; name: string; grade: number };

export type SubjectSummary = {
  id: string;
  contentSubject: string;
  contentGrade: number;
  /** Undefined if the content it points to is no longer available. */
  title: string | undefined;
};

export type ClassDetails = ClassSummary & { subjects: SubjectSummary[] };

/** Creates a class in the teacher's workspace. */
export async function createClass(
  teacher: Teacher,
  input: NewClass,
): Promise<{ id: string }> {
  // The page has already checked the form; checking again here keeps the
  // rule true for every caller.
  const { name, grade } = newClassSchema.parse(input);
  return db.class.create({
    data: { workspaceId: teacher.workspaceId, name, grade },
    select: { id: true },
  });
}

/** The teacher's classes, oldest first. */
export async function listClasses(teacher: Teacher): Promise<ClassSummary[]> {
  return db.class.findMany({
    where: { workspaceId: teacher.workspaceId },
    select: { id: true, name: true, grade: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

/** One of the teacher's classes with its subjects, or undefined. */
export async function getClass(
  teacher: Teacher,
  classId: string,
): Promise<ClassDetails | undefined> {
  const found = await db.class.findFirst({
    where: { id: classId, workspaceId: teacher.workspaceId },
    select: {
      id: true,
      name: true,
      grade: true,
      subjects: {
        select: { id: true, contentSubject: true, contentGrade: true },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  if (!found) return undefined;
  return {
    ...found,
    subjects: found.subjects.map((subject) => ({
      ...subject,
      title: AVAILABLE_CONTENT.find(
        (option) =>
          option.subject === subject.contentSubject &&
          option.grade === subject.contentGrade,
      )?.title,
    })),
  };
}
