import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { formatSignInCode } from "@/domain/sign-in-code";
import { ar } from "@/messages/ar";
import { requireTeacher } from "@/server/auth/current-teacher";
import {
  teacherClassPage,
  teacherDeleteStudentPage,
} from "@/server/auth/routes";
import { getStudent } from "@/server/students/students";
import { CodeText } from "@/ui/code-text";
import { Loading } from "@/ui/loading";

import { resetPinAction } from "../../../../student-actions";
import { ResetPinForm } from "./reset-pin-form";

export const metadata: Metadata = { title: ar.teacher.student.title };

type Params =
  PageProps<"/teacher/classes/[classId]/students/[studentId]">["params"];

const text = ar.teacher.student;

// One student: their sign-in code, a PIN reset, and the way to delete them.
// The student needs the signed-in teacher, so the page waits in <Suspense>. A
// student from another workspace, or from another class than the address
// says, gets the not-found page (ADR 006).
export default function StudentPage({
  params,
}: PageProps<"/teacher/classes/[classId]/students/[studentId]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      <Suspense fallback={<Loading />}>
        <TeacherStudent params={params} />
      </Suspense>
    </main>
  );
}

async function TeacherStudent({ params }: { params: Params }) {
  const teacher = await requireTeacher();
  const { classId, studentId } = await params;
  const student = await getStudent(teacher, studentId);
  if (!student || student.classId !== classId) notFound();

  return (
    <>
      <Link
        href={teacherClassPage(student.classId)}
        className="self-start text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        {text.back}
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">
          <bdi>{student.displayName}</bdi>
        </h1>
        <p>
          <span className="text-muted-foreground">{text.code}</span>{" "}
          <CodeText
            value={formatSignInCode(student.signInCode)}
            className="font-bold"
          />
        </p>
      </div>
      <section aria-labelledby="pin-title" className="flex flex-col gap-3">
        <h2 id="pin-title" className="text-xl font-bold">
          {text.pinTitle}
        </h2>
        <p className="text-muted-foreground">{text.pinHint}</p>
        <ResetPinForm action={resetPinAction.bind(null, student.id)} />
      </section>
      <section aria-labelledby="delete-title" className="flex flex-col gap-3">
        <h2 id="delete-title" className="text-xl font-bold">
          {text.deleteTitle}
        </h2>
        <Link
          href={teacherDeleteStudentPage(student.classId, student.id)}
          className="self-start text-destructive underline underline-offset-4"
        >
          {text.deleteLink}
        </Link>
      </section>
    </>
  );
}
