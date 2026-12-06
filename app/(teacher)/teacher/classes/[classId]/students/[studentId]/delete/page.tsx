import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ar } from "@/messages/ar";
import { requireTeacher } from "@/server/auth/current-teacher";
import { teacherStudentPage } from "@/server/auth/routes";
import { getStudent } from "@/server/students/students";

import { deleteStudentAction } from "../../../../../student-actions";
import { DeleteStudentButton } from "./delete-student-button";

export const metadata: Metadata = { title: ar.teacher.deleteStudent.title };

type Params =
  PageProps<"/teacher/classes/[classId]/students/[studentId]/delete">["params"];

const text = ar.teacher.deleteStudent;

// Asks before deleting a student, and says what goes: everything of theirs,
// and their data on the phone the next time it's online with Darsi open.
export default function DeleteStudentPage({
  params,
}: PageProps<"/teacher/classes/[classId]/students/[studentId]/delete">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">{text.title}</h1>
      <Suspense>
        <DeleteStudent params={params} />
      </Suspense>
    </main>
  );
}

async function DeleteStudent({ params }: { params: Params }) {
  const teacher = await requireTeacher();
  const { classId, studentId } = await params;
  const student = await getStudent(teacher, studentId);
  if (!student || student.classId !== classId) notFound();

  return (
    <>
      <p className="text-lg">
        {text.student} <bdi className="font-bold">{student.displayName}</bdi>
      </p>
      <p>{text.body}</p>
      <p className="text-muted-foreground">{text.phone}</p>
      <form
        action={deleteStudentAction.bind(null, student.classId, student.id)}
        className="flex gap-2"
      >
        <DeleteStudentButton />
        <Link
          href={teacherStudentPage(student.classId, student.id)}
          className="inline-flex h-9 items-center px-2.5 text-sm font-medium underline-offset-4 hover:underline"
        >
          {text.cancel}
        </Link>
      </form>
    </>
  );
}
