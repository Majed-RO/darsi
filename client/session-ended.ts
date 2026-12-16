// The student whose session the sync found ended (ADR 015), passed from the
// practice app to the sign-in page it opens in the same tab. The sign-in page
// signs that student out, but only if they're still the phone's current
// student: another student may have signed in meanwhile, in another tab,
// and their session isn't the one that ended.
//
// Kept in sessionStorage, which belongs to this tab alone and survives the
// page load, and never in the address, so no student ID reaches the server's
// logs. Where storage isn't available, nothing is noted, and the sign-in page
// switches student as it always did.

export const SESSION_ENDED_KEY = "darsi-session-ended";

/** Notes that this student's session has ended, for the next sign-in page. */
export function noteSessionEnded(studentId: string): void {
  try {
    sessionStorage.setItem(SESSION_ENDED_KEY, studentId);
  } catch {
    // No storage: the sign-in page switches student without checking.
  }
}

/** The student noted, once: reading it removes it. */
export function takeSessionEnded(): string | undefined {
  try {
    const studentId = sessionStorage.getItem(SESSION_ENDED_KEY) ?? undefined;
    sessionStorage.removeItem(SESSION_ENDED_KEY);
    return studentId;
  } catch {
    return undefined;
  }
}
