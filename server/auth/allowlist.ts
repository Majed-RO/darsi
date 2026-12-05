/**
 * Emails are compared in lowercase, ignoring spaces around them. The
 * allowlist from env.ts is already in this form, and stored emails are too.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Whether an email is on the teacher allowlist (TEACHER_EMAILS). */
export function isOnAllowlist(
  email: string,
  allowlist: readonly string[],
): boolean {
  return allowlist.includes(normalizeEmail(email));
}
