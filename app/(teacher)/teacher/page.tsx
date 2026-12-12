import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";
import { requireTeacher } from "@/server/auth/current-teacher";
import { teacherClassPage } from "@/server/auth/routes";
import { CLASS_NAME_MAX_LENGTH, listClasses } from "@/server/classes/classes";
import { Loading } from "@/ui/loading";

import { SignOutButton } from "../sign-out-button";
import { NewClassForm } from "./new-class-form";

export const metadata: Metadata = { title: ar.teacher.title };

// The teacher's home: their classes, and a form for a new one. Server-rendered
// and online only. The heading is prerendered; the rest needs the signed-in
// teacher, so it waits in <Suspense> (cacheComponents) and redirects anyone
// who isn't one.
export default function TeacherHome() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">{ar.teacher.title}</h1>
      <Suspense fallback={<Loading />}>
        <SignedInTeacher />
      </Suspense>
    </main>
  );
}

async function SignedInTeacher() {
  const teacher = await requireTeacher();
  const classes = await listClasses(teacher);
  const text = ar.teacher.classes;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex gap-1">
          <span className="text-muted-foreground">{ar.teacher.account}</span>
          <bdi>{teacher.name}</bdi>
        </p>
        <SignOutButton />
      </div>
      <section aria-labelledby="classes-title" className="flex flex-col gap-3">
        <h2 id="classes-title" className="text-xl font-bold">
          {text.title}
        </h2>
        {classes.length === 0 ? (
          <p className="text-muted-foreground">{text.empty}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {classes.map(({ id, name, grade }) => (
              <li key={id}>
                <Link
                  href={teacherClassPage(id)}
                  className="flex flex-col gap-1 rounded-lg border p-3 transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <bdi className="font-medium">{name}</bdi>
                  <span className="text-sm text-muted-foreground">
                    {gradeName(grade)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section
        aria-labelledby="new-class-title"
        className="flex flex-col gap-3"
      >
        <h2 id="new-class-title" className="text-xl font-bold">
          {text.newClass}
        </h2>
        {/* Next.js keeps a page it leaves, hidden, with its form as it was.
            Keyed by the newest class, the form starts empty again after it
            creates one, instead of showing that class's name and messages. */}
        <NewClassForm
          key={classes.at(-1)?.id}
          nameMaxLength={CLASS_NAME_MAX_LENGTH}
        />
      </section>
    </>
  );
}
