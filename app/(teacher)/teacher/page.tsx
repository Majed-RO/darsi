import type { Metadata } from "next";
import { Suspense } from "react";

import { ar } from "@/messages/ar";
import { requireTeacher } from "@/server/auth/current-teacher";

import { SignOutButton } from "../sign-out-button";

export const metadata: Metadata = { title: ar.teacher.title };

// The teacher's home: server-rendered and online only. The heading is
// prerendered; the rest needs the signed-in teacher, so it waits in
// <Suspense> (cacheComponents) and redirects anyone who isn't one.
export default function TeacherHome() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">{ar.teacher.title}</h1>
      <Suspense>
        <SignedInTeacher />
      </Suspense>
    </main>
  );
}

async function SignedInTeacher() {
  const teacher = await requireTeacher();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex gap-1">
          <span className="text-muted-foreground">{ar.teacher.account}</span>
          <bdi>{teacher.name}</bdi>
        </p>
        <SignOutButton />
      </div>
      <p className="text-muted-foreground">{ar.common.comingSoon}</p>
    </>
  );
}
