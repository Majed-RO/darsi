// The teacher pages' addresses, shared by proxy.ts, Clerk's provider and the
// pages, so a change of path can't leave one of them behind.

export const TEACHER_HOME = "/teacher";
export const TEACHER_SIGN_IN = "/teacher/sign-in";
export const TEACHER_NOT_ALLOWED = "/teacher/not-allowed";

/** One of the teacher's classes. */
export function teacherClassPage(classId: string): string {
  return `${TEACHER_HOME}/classes/${encodeURIComponent(classId)}`;
}
