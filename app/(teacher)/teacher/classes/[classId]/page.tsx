import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { formatSignInCode } from "@/domain/sign-in-code";
import { STUDENT_NAME_MAX_LENGTH } from "@/domain/student-name";
import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";
import { requireTeacher } from "@/server/auth/current-teacher";
import { TEACHER_HOME, teacherStudentPage } from "@/server/auth/routes";
import { getClass } from "@/server/classes/classes";
import { AVAILABLE_CONTENT } from "@/server/content";
import { listStudents } from "@/server/students/students";
import { CodeText } from "@/ui/code-text";
import { Loading } from "@/ui/loading";

import { addSubjectAction } from "../../actions";
import { toContentValue } from "../../class-forms";
import { addStudentAction } from "../../student-actions";
import { AddStudentForm } from "./add-student-form";
import { AddSubjectForm, type ContentChoice } from "./add-subject-form";

export const metadata: Metadata = { title: ar.teacher.class.title };

type Params = PageProps<"/teacher/classes/[classId]">["params"];

// One class: its subjects and its students, each with a form to add one. The
// students are listed with their sign-in codes, for a lost slip. The back link is
// prerendered; the class needs the signed-in teacher, so it waits in
// <Suspense>. A class from another workspace gets the same not-found page as
// one that doesn't exist (ADR 006).
export default function ClassPage({
  params,
}: PageProps<"/teacher/classes/[classId]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <Link
        href={TEACHER_HOME}
        className="self-start text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        {ar.teacher.class.back}
      </Link>
      <Suspense fallback={<Loading />}>
        <TeacherClass params={params} />
      </Suspense>
    </main>
  );
}

async function TeacherClass({ params }: { params: Params }) {
  const teacher = await requireTeacher();
  const { classId } = await params;
  const [found, students] = await Promise.all([
    getClass(teacher, classId),
    listStudents(teacher, classId),
  ]);
  if (!found) notFound();

  const text = ar.teacher.class;
  // A class has each content subject once, so only the subjects it doesn't
  // have yet can be added.
  const choices: ContentChoice[] = AVAILABLE_CONTENT.filter(
    ({ subject }) =>
      !found.subjects.some(({ contentSubject }) => contentSubject === subject),
  ).map((option) => ({
    value: toContentValue(option),
    label: contentLabel(option.title, option.grade),
  }));

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">
          <bdi>{found.name}</bdi>
        </h1>
        <p className="text-muted-foreground">{gradeName(found.grade)}</p>
      </div>
      <section aria-labelledby="subjects-title" className="flex flex-col gap-3">
        <h2 id="subjects-title" className="text-xl font-bold">
          {text.subjects}
        </h2>
        {found.subjects.length === 0 ? (
          <p className="text-muted-foreground">{text.noSubjects}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {found.subjects.map(({ id, title, contentGrade }) => (
              <li key={id} className="rounded-lg border p-3">
                {contentLabel(title ?? text.unavailableSubject, contentGrade)}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section
        aria-labelledby="add-subject-title"
        className="flex flex-col gap-3"
      >
        <h2 id="add-subject-title" className="text-xl font-bold">
          {text.addSubject}
        </h2>
        {choices.length === 0 ? (
          <p className="text-muted-foreground">{text.allAdded}</p>
        ) : (
          <AddSubjectForm
            action={addSubjectAction.bind(null, found.id)}
            choices={choices}
          />
        )}
      </section>
      <section aria-labelledby="students-title" className="flex flex-col gap-3">
        <h2 id="students-title" className="text-xl font-bold">
          {ar.teacher.students.title}
        </h2>
        {students.length === 0 ? (
          <p className="text-muted-foreground">{ar.teacher.students.empty}</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {ar.teacher.students.codesHint}
            </p>
            <ul
              aria-labelledby="students-title"
              className="flex flex-col gap-2"
            >
              {students.map(({ id, displayName, signInCode }) => (
                <li key={id}>
                  <Link
                    href={teacherStudentPage(found.id, id)}
                    className="flex items-baseline justify-between gap-4 rounded-lg border p-3 hover:bg-muted"
                  >
                    <bdi>{displayName}</bdi>
                    <CodeText
                      value={formatSignInCode(signInCode)}
                      className="text-muted-foreground"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <section
        aria-labelledby="add-student-title"
        className="flex flex-col gap-3"
      >
        <h2 id="add-student-title" className="text-xl font-bold">
          {ar.teacher.students.addStudent}
        </h2>
        <AddStudentForm
          action={addStudentAction.bind(null, found.id)}
          nameMaxLength={STUDENT_NAME_MAX_LENGTH}
        />
      </section>
    </>
  );
}

/** "الرياضيات، الصف السابع": a subject and the grade of its content. */
function contentLabel(title: string, grade: number): string {
  return [title, gradeName(grade)].join(ar.common.separator);
}
