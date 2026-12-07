// The sign-in and teacher pages' addresses, shared by proxy.ts, Clerk's
// provider and the pages, so a change of path can't leave one of them behind.

export const TEACHER_HOME = "/teacher";
export const TEACHER_SIGN_IN = "/teacher/sign-in";
export const TEACHER_NOT_ALLOWED = "/teacher/not-allowed";
export const STUDENT_SIGN_IN = "/sign-in";
/** Where a student goes once signed in: the practice app. */
export const PRACTICE_HOME = "/practice";

/** One of the teacher's classes. */
export function teacherClassPage(classId: string): string {
  return `${TEACHER_HOME}/classes/${encodeURIComponent(classId)}`;
}

/** One student of the teacher's class. */
export function teacherStudentPage(classId: string, studentId: string): string {
  return `${teacherClassPage(classId)}/students/${encodeURIComponent(studentId)}`;
}

/** The page that asks before deleting a student. */
export function teacherDeleteStudentPage(
  classId: string,
  studentId: string,
): string {
  return `${teacherStudentPage(classId, studentId)}/delete`;
}

/**
 * The slip's link, which opens the student's PIN screen. The code goes after
 * "#": browsers never send that part, so the code stays out of the server's
 * and the hosting's request logs, and only the page reads it.
 */
export function studentSignInLink(origin: string, signInCode: string): string {
  return `${origin}${STUDENT_SIGN_IN}#${signInCode}`;
}
