"use server";

import {
  clearStudentSessionCookie,
  readStudentSessionToken,
  setStudentSessionCookie,
} from "@/server/auth/student-cookie";
import {
  endStudentSession,
  type NewSession,
  type SignedInStudent,
} from "@/server/auth/student-session";
import {
  type ChoosePinResult,
  chooseStudentPin,
  type CodeLookup,
  findStudentByCode,
  type SignedIn,
  type SignInResult,
  signInStudent,
} from "@/server/auth/student-sign-in";

// The student sign-in page's Server Actions. The sign-in page is online only
// and never kept on the phone, so its actions can't go stale after a
// deployment, unlike the practice app's (ADR 002). The rules are in
// server/auth; these pass the typed values on and keep the session's token
// in its cookie: it never reaches the page's JavaScript.

/** What the page gets back from a sign-in: the student, never the token. */
type Answer<Result> =
  Exclude<Result, SignedIn> | { status: "signed-in"; student: SignedInStudent };

export type SignInAnswer = Answer<SignInResult>;
export type ChoosePinAnswer = Answer<ChoosePinResult>;

/** The first name of the code's student, for the PIN screen's greeting. */
export async function lookUpCodeAction(code: unknown): Promise<CodeLookup> {
  return findStudentByCode(text(code));
}

/** Checks the student's PIN, and signs them in with their own PIN. */
export async function signInAction(
  code: unknown,
  pin: unknown,
): Promise<SignInAnswer> {
  return withCookie(await signInStudent(text(code), text(pin)));
}

/** Replaces the temporary PIN with the student's own, and signs them in. */
export async function choosePinAction(
  code: unknown,
  temporaryPin: unknown,
  newPin: unknown,
): Promise<ChoosePinAnswer> {
  return withCookie(
    await chooseStudentPin(text(code), text(temporaryPin), text(newPin)),
  );
}

/**
 * Signs the phone's student out on the server: when they switch student, the
 * sign-in page opens with nobody signed in on the phone.
 */
export async function endSessionAction(): Promise<void> {
  const token = await readStudentSessionToken();
  if (token === undefined) return;
  await endStudentSession(token);
  await clearStudentSessionCookie();
}

/** Puts a new session's token in the cookie, and leaves it out of the answer. */
async function withCookie<Result extends SignInResult | ChoosePinResult>(
  result: Result,
): Promise<Answer<Result>> {
  if (result.status !== "signed-in") return result as Answer<Result>;
  await replaceSession(result.session);
  return { status: "signed-in", student: result.student };
}

/** One session per phone: the previous one ends when another starts. */
async function replaceSession(session: NewSession): Promise<void> {
  const previous = await readStudentSessionToken();
  if (previous !== undefined) await endStudentSession(previous);
  await setStudentSessionCookie(session);
}

/** A value from the browser as text: anything else counts as nothing. */
function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}
