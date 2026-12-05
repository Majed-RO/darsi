import { isOnAllowlist, normalizeEmail } from "./allowlist";
import {
  ensureWorkspace,
  findTeacher,
  type TeacherIdentity,
} from "./ensure-workspace";

/**
 * The signed-in teacher. Teacher use cases take it as an argument and scope
 * every query by its workspace, never by an ID from the browser; tests pass
 * one in directly instead of signing in to Clerk.
 */
export type Teacher = { kind: "teacher" } & TeacherIdentity;

export type TeacherCheck =
  { allowed: true; teacher: Teacher } | { allowed: false };

/** What Clerk says about the signed-in person. */
export type ClerkProfile = {
  name: string;
  email: string;
  emailVerified: boolean;
};

const NOT_ALLOWED: TeacherCheck = { allowed: false };

/**
 * Decides whether the person Clerk signed in is a teacher, on every request.
 *
 * - Known teacher: their stored email must still be on the allowlist, so
 *   taking an email off the list locks that person out at once.
 * - First sign-in: Clerk is asked for the profile (only then, since it's a
 *   request to Clerk). A verified email on the allowlist gets a user and a
 *   workspace; anyone else is refused and nothing is stored.
 */
export async function resolveTeacher(
  clerkUserId: string,
  options: {
    allowlist: readonly string[];
    loadProfile: () => Promise<ClerkProfile | undefined>;
  },
): Promise<TeacherCheck> {
  const known = await findTeacher(clerkUserId);
  if (known) {
    return isOnAllowlist(known.email, options.allowlist)
      ? allow(known)
      : NOT_ALLOWED;
  }
  const profile = await options.loadProfile();
  if (
    !profile?.emailVerified ||
    !isOnAllowlist(profile.email, options.allowlist)
  ) {
    return NOT_ALLOWED;
  }
  return allow(
    await ensureWorkspace({
      clerkUserId,
      name: profile.name,
      email: normalizeEmail(profile.email),
    }),
  );
}

function allow(identity: TeacherIdentity): TeacherCheck {
  return { allowed: true, teacher: { kind: "teacher", ...identity } };
}
