import "server-only";

import { cookies } from "next/headers";

import type { NewSession } from "./student-session";

// The cookie that holds a student's session token (ADR 005).
//
// - `__Host-`: the browser accepts it only from Darsi's own address, over
//   HTTPS, for the whole site, so no other site or path can set or read it.
//   Browsers count localhost as secure, so it works in development and tests.
// - HttpOnly: the page's JavaScript can't read it.
// - SameSite=Strict: never sent with a request started by another site. The
//   slip's link opens the sign-in page, which doesn't need it.
export const STUDENT_SESSION_COOKIE = "__Host-darsi-session";

/** Gives the phone the new session's token, until the session expires. */
export async function setStudentSessionCookie(
  session: NewSession,
): Promise<void> {
  (await cookies()).set(STUDENT_SESSION_COOKIE, session.token, {
    ...ATTRIBUTES,
    expires: session.expiresAt,
  });
}

const ATTRIBUTES = {
  httpOnly: true,
  secure: true,
  sameSite: "strict",
  path: "/",
} as const;

/** The phone's session token, if it has one. */
export async function readStudentSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(STUDENT_SESSION_COOKIE)?.value;
}

/**
 * Removes the session token from the phone. A `__Host-` cookie is only
 * replaced by one with the same attributes, so it's set again, already
 * expired, rather than deleted by name.
 */
export async function clearStudentSessionCookie(): Promise<void> {
  (await cookies()).set(STUDENT_SESSION_COOKIE, "", {
    ...ATTRIBUTES,
    maxAge: 0,
  });
}
