import type { Metadata } from "next";

import { ar } from "@/messages/ar";

export const metadata: Metadata = { title: ar.teacher.title };

// The teacher pages: server-rendered and online only. A placeholder until
// teacher sign-in arrives.
export default function TeacherHome() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">{ar.teacher.title}</h1>
      <p className="text-muted-foreground">{ar.common.comingSoon}</p>
    </main>
  );
}
