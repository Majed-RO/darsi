import "server-only";

import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { cache } from "react";

import { env } from "@/env";

import { TEACHER_NOT_ALLOWED } from "./routes";
import { type ClerkProfile, resolveTeacher, type Teacher } from "./teacher";

/**
 * The signed-in teacher, for every teacher page and Server Action: Clerk's
 * session, checked against the allowlist. A signed-out visitor is sent to the
 * sign-in page, and a signed-in person who isn't a teacher to the "not
 * allowed" page. Cached for the request, so a page and its parts share one
 * check.
 *
 * The only part of teacher sign-in that talks to Clerk; the rules are in
 * resolveTeacher, which is tested without Clerk.
 */
export const requireTeacher = cache(async (): Promise<Teacher> => {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();
  const check = await resolveTeacher(userId, {
    allowlist: env.TEACHER_EMAILS,
    loadProfile: loadClerkProfile,
  });
  if (!check.allowed) redirect(TEACHER_NOT_ALLOWED);
  return check.teacher;
});

async function loadClerkProfile(): Promise<ClerkProfile | undefined> {
  const user = await currentUser();
  const email = user?.primaryEmailAddress;
  if (!user || !email) return undefined;
  return {
    // Teachers sign up with an email only, so the name may be missing.
    name: user.fullName ?? email.emailAddress.split("@")[0] ?? "",
    email: email.emailAddress,
    emailVerified: email.verification?.status === "verified",
  };
}
