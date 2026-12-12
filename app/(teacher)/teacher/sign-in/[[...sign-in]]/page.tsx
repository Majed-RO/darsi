import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ar } from "@/messages/ar";
import { TEACHER_HOME, TEACHER_SIGN_IN } from "@/server/auth/routes";
import { Loading } from "@/ui/loading";

export const metadata: Metadata = { title: ar.teacherSignIn.title };

// Clerk's sign-in screen. The optional catch-all segment lets Clerk move
// through its steps (the email, then the code) under this one path. There's
// no sign-up: teacher accounts are created in Clerk's dashboard.
//
// <SignIn> reads the URL, so it sits in <Suspense>: with cacheComponents, the
// rest of the page is prerendered and Clerk's form is filled in on request.
// The same placeholder then stays until Clerk's script has drawn its form.
export default function TeacherSignIn() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center p-4">
      <Suspense fallback={<Loading />}>
        <SignIn
          path={TEACHER_SIGN_IN}
          withSignUp={false}
          fallbackRedirectUrl={TEACHER_HOME}
          fallback={<Loading />}
        />
      </Suspense>
    </main>
  );
}
