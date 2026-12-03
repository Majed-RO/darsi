import type { Metadata } from "next";

import { ar } from "@/messages/ar";

export const metadata: Metadata = { title: ar.studentSignIn.title };

// Student sign-in: server-rendered and online only, never served from the
// offline cache. A placeholder until student sign-in arrives.
export default function StudentSignIn() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">{ar.studentSignIn.title}</h1>
      <p className="text-muted-foreground">{ar.common.comingSoon}</p>
    </main>
  );
}
