import type { Metadata } from "next";

import { ar } from "@/messages/ar";

import { SignOutButton } from "../../sign-out-button";

export const metadata: Metadata = { title: ar.teacher.notAllowed.title };

// Where requireTeacher sends a person Clerk signed in whose email isn't on
// the teacher allowlist. Nothing was stored for them; they can only sign out.
export default function NotAllowed() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">{ar.teacher.notAllowed.title}</h1>
      <p className="text-muted-foreground">{ar.teacher.notAllowed.body}</p>
      <div>
        <SignOutButton />
      </div>
    </main>
  );
}
