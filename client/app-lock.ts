// The app lock on the phone (ADR 021): what the browser keeps of an opening,
// and the PIN check, which works offline. The rules are in
// domain/app-lock.ts and domain/pin.ts.
//
// An opening belongs to its tab. The browser keeps it in the tab's session
// storage, which survives a reload and goes when the tab, or the installed
// app, is closed: so a reload doesn't ask for the PIN, and opening Darsi
// again does.

import { useCallback, useSyncExternalStore } from "react";

import {
  isUnlocked,
  LOCK_AFTER_MS,
  lockedOutUntil,
  type Unlock,
} from "@/domain/app-lock";
import { afterWrongPin, NO_LOCKOUT, type PinLockout } from "@/domain/pin";

import { verifyPinForLock } from "./pin-lock-hash";
import {
  type Store,
  storedStudent,
  type StoredStudent,
  StudentNotStoredError,
  updatePinLockout,
} from "./store";

const KEY = "darsi-unlocked";

/** The opening is written again at most this often while Darsi is used. */
const WRITE_EVERY_MS = 1000;

/** What counts as using Darsi: only what the student does. */
const USES = ["pointerdown", "keydown", "wheel"] as const;

/**
 * What an opening remembers of the sign-in whose PIN opened it: whose it was
 * and when. Signing in again, with a new PIN after a reset for example, ends
 * what the last one opened, in every tab.
 */
type SignIn = Pick<StoredStudent, "id" | "signedInAt">;

function nameOf({ id, signedInAt }: SignIn): string {
  return `${id} ${signedInAt}`;
}

// Used only when the browser refuses session storage: Darsi then asks again
// after a reload.
let inMemory: string | null = null;

function readUnlock(): Unlock | undefined {
  let text = inMemory;
  try {
    text = sessionStorage.getItem(KEY) ?? inMemory;
  } catch {
    // Refused: what this page remembers.
  }
  if (text === null) return undefined;
  try {
    const value = JSON.parse(text) as Partial<Unlock> | null;
    return typeof value?.signIn === "string" &&
      typeof value.lastUsedAt === "number"
      ? { signIn: value.signIn, lastUsedAt: value.lastUsedAt }
      : undefined;
  } catch {
    return undefined;
  }
}

function writeUnlock(unlock: Unlock | undefined): void {
  const text = unlock === undefined ? null : JSON.stringify(unlock);
  inMemory = null;
  try {
    if (text === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, text);
  } catch {
    inMemory = text;
  }
}

/** The page's watchers, told when a PIN opens Darsi. */
const watchers = new Set<() => void>();

/**
 * Opens Darsi in this tab for a student who just typed their PIN, at the lock
 * or at the sign-in.
 */
export function markUnlocked(student: SignIn): void {
  writeUnlock({ signIn: nameOf(student), lastUsedAt: Date.now() });
  for (const check of watchers) check();
}

/** Whether Darsi is open for this student in this tab now. */
export function isOpenFor(student: SignIn): boolean {
  return isUnlocked(readUnlock(), nameOf(student), Date.now());
}

/**
 * Follows one student's opening: each use keeps it open, and `onChange` is
 * called when it may have opened or locked, until the returned function is
 * called. The time is checked by a timer, and again when the student comes
 * back to the page, since a phone stops the timers of a page out of sight.
 */
export function watchUnlock(student: SignIn, onChange: () => void): () => void {
  const signIn = nameOf(student);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function check() {
    clearTimeout(timer);
    const unlock = readUnlock();
    const now = Date.now();
    if (unlock !== undefined) {
      if (isUnlocked(unlock, signIn, now)) {
        timer = setTimeout(check, unlock.lastUsedAt + LOCK_AFTER_MS - now);
      } else {
        // Over for good: moving the clock back doesn't open it again.
        writeUnlock(undefined);
      }
    }
    onChange();
  }

  function used() {
    const unlock = readUnlock();
    const now = Date.now();
    // The first touch after a long pause locks Darsi; it doesn't extend it.
    if (unlock === undefined || !isUnlocked(unlock, signIn, now)) {
      return check();
    }
    if (Math.abs(now - unlock.lastUsedAt) >= WRITE_EVERY_MS) {
      writeUnlock({ signIn, lastUsedAt: now });
    }
  }

  const options = { capture: true, passive: true };
  for (const use of USES) window.addEventListener(use, used, options);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("pageshow", check);
  watchers.add(check);
  check();
  return () => {
    clearTimeout(timer);
    for (const use of USES) window.removeEventListener(use, used, options);
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("pageshow", check);
    watchers.delete(check);
  };
}

/**
 * Whether Darsi is open for this student, kept up to date (see above); never
 * for nobody. Use it once, in a component that stays through every screen, so
 * using any of them keeps Darsi open.
 */
export function useUnlocked(student: SignIn | undefined): boolean {
  const id = student?.id;
  const signedInAt = student?.signedInAt;
  const subscribe = useCallback(
    (onChange: () => void) =>
      id === undefined || signedInAt === undefined
        ? () => {}
        : watchUnlock({ id, signedInAt }, onChange),
    [id, signedInAt],
  );
  return useSyncExternalStore(
    subscribe,
    () => student !== undefined && isOpenFor(student),
    () => false,
  );
}

/**
 * What the lock says of a PIN. "locked": this was the 5th wrong one, or it
 * wasn't checked, during a lockout.
 */
export type LockPinResult = "right" | "wrong" | "locked";

/**
 * Checks a PIN typed at the lock, on the phone alone. The right one opens
 * Darsi in this tab and clears the wrong ones; a wrong one is saved in the
 * student's record before the answer is given.
 *
 * @throws when the PIN can't be checked: the phone's storage can't be read or
 * written, no longer has the student, or holds a hash this version can't
 * read. The student then signs in again.
 */
export async function checkLockPin(
  store: Store,
  studentId: string,
  pin: string,
): Promise<LockPinResult> {
  const student = await storedStudent(store, studentId);
  if (student === undefined) throw new StudentNotStoredError();
  if (isLockedOut(student.pinLockout)) return "locked";
  const right = await verifyPinForLock(pin, student.pinLockHash);

  // Checking took a moment, so the wrong PINs are read again as they're
  // changed: another tab may have added its own, or locked the student out.
  const found = await updatePinLockout<LockPinResult>(
    store,
    student,
    (before) => {
      if (isLockedOut(before)) return { keep: before, found: "locked" };
      if (right) return { keep: undefined, found: "right" };
      const after = afterWrongPin(before ?? NO_LOCKOUT, new Date());
      return { keep: after.state, found: after.locked ? "locked" : "wrong" };
    },
  );
  // The student signed in again meanwhile: this PIN is for the new record.
  if (found === undefined) return checkLockPin(store, studentId, pin);
  if (found === "right") markUnlocked(student);
  return found;
}

function isLockedOut(pinLockout: PinLockout | undefined): boolean {
  return (
    pinLockout !== undefined &&
    lockedOutUntil(pinLockout, new Date()) !== undefined
  );
}
