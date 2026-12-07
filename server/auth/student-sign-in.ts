import "server-only";

import {
  afterWrongPin,
  checkNewPin,
  lockedUntil,
  minutesUntil,
  NO_LOCKOUT,
  type NewPinError,
  parsePin,
} from "@/domain/pin";
import { parseSignInCode } from "@/domain/sign-in-code";
import { db } from "@/server/db";
import { hashPin, verifyPin } from "@/server/pin-hash";
import type { Prisma } from "@/prisma/generated/client/client";

import {
  type NewSession,
  SIGNED_IN_STUDENT,
  type SignedInStudent,
  startStudentSession,
  toSignedInStudent,
} from "./student-session";

// How a student signs in (ADR 005): their personal sign-in code finds them,
// then their PIN. The first time, and after every reset, the PIN is a
// temporary one the teacher handed over, and the student must choose their
// own before a session starts. Nobody but the student ever learns that PIN.
//
// Every PIN check runs in a transaction that first locks the student's row,
// so two requests at the same moment are checked one after the other: no
// wrong PIN goes uncounted, and only one request can use a temporary PIN.

type Options = { now?: Date };

export type CodeLookup =
  { status: "found"; displayName: string } | { status: "unknown-code" };

/** Why a PIN didn't open the student's space. */
export type PinRefusal =
  | { status: "unknown-code" }
  | { status: "not-a-pin" }
  | {
      status: "wrong-pin";
      /** How many tries are left, from the 3rd wrong PIN on. */
      triesLeft: number | undefined;
    }
  | { status: "locked"; minutesLeft: number }
  /** A temporary PIN the student already replaced (not counted as wrong). */
  | { status: "already-replaced" };

export type SignedIn = {
  status: "signed-in";
  student: SignedInStudent;
  session: NewSession;
};

export type SignInResult =
  | SignedIn
  /** The temporary PIN is right: the student must now choose their own. */
  | { status: "choose-pin" }
  | PinRefusal;

export type ChoosePinResult =
  SignedIn | { status: "new-pin-refused"; error: NewPinError } | PinRefusal;

/**
 * The first name of the student whose code was typed, to greet them on the
 * PIN screen, so a mistyped code or a swapped slip shows before a PIN is
 * tried. Nothing else about the student is told.
 */
export async function findStudentByCode(
  typedCode: string,
): Promise<CodeLookup> {
  const code = parseSignInCode(typedCode);
  if (code === undefined) return { status: "unknown-code" };
  const student = await db.student.findUnique({
    where: { signInCode: code },
    select: { displayName: true },
  });
  return student
    ? { status: "found", displayName: student.displayName }
    : { status: "unknown-code" };
}

/**
 * Checks a student's PIN. With their own PIN, a session starts. With a
 * temporary PIN, no session starts yet: the student must choose a PIN first
 * (`chooseStudentPin`).
 */
export async function signInStudent(
  typedCode: string,
  typedPin: string,
  { now = new Date() }: Options = {},
): Promise<SignInResult> {
  const pin = parsePin(typedPin);
  if (pin === undefined) return { status: "not-a-pin" };
  return withLockedStudent(typedCode, async (tx, student) => {
    const refusal = await checkPin(tx, student, pin, now);
    if (refusal) return refusal;
    if (student.pinIsTemporary) return { status: "choose-pin" };
    return signedIn(tx, student, now);
  });
}

/**
 * Replaces the student's temporary PIN with the one they chose, and starts a
 * session. The temporary PIN is checked again, like any PIN, because this is
 * a request of its own. It's kept as the replaced temporary PIN, so typing it
 * later tells the student it was already replaced.
 *
 * Only one request can use a temporary PIN: the replacement happens only if
 * the PIN is still temporary and still this one. Of two requests at the same
 * moment with different new PINs, one gets the session and the other
 * "already-replaced".
 *
 * The same choice sent again, when the answer to the first was lost on the
 * way, signs the student in: the temporary PIN was replaced by exactly this
 * PIN, which signs them in anyway. Any other new PIN sent with the replaced
 * temporary PIN is a guess at the student's PIN, so it counts as a wrong one:
 * whoever handed over the slip knows that temporary PIN.
 */
export async function chooseStudentPin(
  typedCode: string,
  typedTemporaryPin: string,
  typedNewPin: string,
  { now = new Date() }: Options = {},
): Promise<ChoosePinResult> {
  const temporaryPin = parsePin(typedTemporaryPin);
  if (temporaryPin === undefined) return { status: "not-a-pin" };
  const chosen = checkNewPin(typedNewPin, temporaryPin);
  if (!chosen.ok) return { status: "new-pin-refused", error: chosen.error };
  // Hashed before the row is locked: it's the slow part.
  const newPinHash = await hashPin(chosen.pin);

  return withLockedStudent(typedCode, async (tx, student) => {
    const refusal = await checkPin(tx, student, temporaryPin, now);
    if (refusal?.status === "already-replaced") {
      if (await verifyPin(chosen.pin, student.pinHash)) {
        // A right PIN starts the count of wrong ones again (see checkPin).
        if (student.failedPinAttempts > 0) {
          await tx.student.update({
            where: { id: student.id },
            data: NO_LOCKOUT,
          });
        }
        return signedIn(tx, student, now);
      }
      const wrong = await countWrongPin(tx, student, now);
      return wrong.status === "locked" ? wrong : refusal;
    }
    if (refusal) return refusal;
    // The student's own PIN typed as the temporary one: there's no
    // temporary PIN left to replace.
    if (!student.pinIsTemporary) return { status: "already-replaced" };
    const { count } = await tx.student.updateMany({
      where: { id: student.id, pinIsTemporary: true, pinHash: student.pinHash },
      data: {
        pinHash: newPinHash,
        pinIsTemporary: false,
        replacedTempPinHash: student.pinHash,
        ...NO_LOCKOUT,
      },
    });
    if (count === 0) return { status: "already-replaced" };
    return signedIn(tx, student, now);
  });
}

const LOCKED_STUDENT = {
  ...SIGNED_IN_STUDENT,
  pinHash: true,
  pinIsTemporary: true,
  replacedTempPinHash: true,
  failedPinAttempts: true,
  lockedUntil: true,
} as const;

type LockedStudent = Prisma.StudentGetPayload<{
  select: typeof LOCKED_STUDENT;
}>;

/**
 * Runs `work` in a transaction that holds the lock on the row of the student
 * whose code was typed. An unknown code gives "unknown-code".
 */
async function withLockedStudent<T>(
  typedCode: string,
  work: (tx: Prisma.TransactionClient, student: LockedStudent) => Promise<T>,
): Promise<T | { status: "unknown-code" }> {
  const code = parseSignInCode(typedCode);
  if (code === undefined) return { status: "unknown-code" };
  return db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Student" WHERE "signInCode" = ${code} FOR UPDATE`;
    const id = rows[0]?.id;
    if (id === undefined) return { status: "unknown-code" as const };
    const student = await tx.student.findUniqueOrThrow({
      where: { id },
      select: LOCKED_STUDENT,
    });
    return work(tx, student);
  });
}

/**
 * Checks `pin` against the student's PIN, counting a wrong one, and returns
 * why it's refused, or `undefined` if it's right. During a lockout, the PIN
 * isn't checked or counted. A temporary PIN the student already replaced
 * isn't counted either: the student is told instead (it may mean someone
 * else used it).
 */
async function checkPin(
  tx: Prisma.TransactionClient,
  student: LockedStudent,
  pin: string,
  now: Date,
): Promise<PinRefusal | undefined> {
  const lockout = lockedUntil(student, now);
  if (lockout) {
    return { status: "locked", minutesLeft: minutesUntil(lockout, now) };
  }
  if (await verifyPin(pin, student.pinHash)) {
    if (student.failedPinAttempts > 0 || student.lockedUntil !== null) {
      await tx.student.update({ where: { id: student.id }, data: NO_LOCKOUT });
    }
    return undefined;
  }
  if (
    student.replacedTempPinHash !== null &&
    (await verifyPin(pin, student.replacedTempPinHash))
  ) {
    return { status: "already-replaced" };
  }
  return countWrongPin(tx, student, now);
}

/** Counts a wrong PIN, locking the student out at the 5th (domain/pin.ts). */
async function countWrongPin(
  tx: Prisma.TransactionClient,
  student: LockedStudent,
  now: Date,
): Promise<
  | { status: "locked"; minutesLeft: number }
  | { status: "wrong-pin"; triesLeft: number | undefined }
> {
  const wrong = afterWrongPin(student, now);
  await tx.student.update({ where: { id: student.id }, data: wrong.state });
  return wrong.locked
    ? { status: "locked", minutesLeft: minutesUntil(wrong.until, now) }
    : { status: "wrong-pin", triesLeft: wrong.triesLeft };
}

async function signedIn(
  tx: Prisma.TransactionClient,
  student: LockedStudent,
  now: Date,
): Promise<SignedIn> {
  return {
    status: "signed-in",
    student: toSignedInStudent(student),
    session: await startStudentSession(tx, student.id, now),
  };
}
