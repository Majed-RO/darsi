// Students' PINs. A PIN is 4 digits, shown and typed in Western digits, like
// sign-in codes (ADR 011). The teacher only ever gets a temporary PIN, shown
// once; the student replaces it with their own at the first sign-in.
//
// The lockout: 5 wrong PINs in a row lock the student out for 15 minutes.
// Tries during a lockout are refused without being checked or counted, and a
// right PIN starts the count again. When the lockout ends, the student has 5
// new tries. From the 3rd wrong PIN on, the student is told how many are left,
// so a child can stop and ask before being locked out.

import { toWesternDigits } from "./digits";
import { type RandomInt, randomDigits } from "./random";

export const PIN_LENGTH = 4;

/** Wrong PINs in a row that lock a student out. */
export const MAX_WRONG_PINS = 5;

/** How long a lockout lasts. */
export const LOCKOUT_MINUTES = 15;

/** From which wrong PIN on the student is told the tries left. */
export const TRIES_LEFT_FROM = 3;

const MINUTE_MS = 60_000;

const PIN = /^[0-9]{4}$/;

/** Spaces of every kind and invisible direction marks, as in sign-in codes. */
const SEPARATORS = /[\s\p{Cf}]/gu;

/** A new temporary PIN for a student: 4 random digits. */
export function newTemporaryPin(random: RandomInt): string {
  return randomDigits(PIN_LENGTH, random);
}

/** Whether `value` is a PIN as checked: exactly 4 Western digits. */
export function isPin(value: string): boolean {
  return PIN.test(value);
}

/**
 * A typed PIN as checked, or `undefined` if it isn't one. Digits can be in
 * any of the three scripts phones type here (Western, Arabic-Indic, Persian;
 * domain/digits.ts), with spaces anywhere: "١ ٢ ٣ ٤" gives "1234".
 */
export function parsePin(typed: string): string | undefined {
  const pin = toWesternDigits(typed.replace(SEPARATORS, ""));
  return isPin(pin) ? pin : undefined;
}

/**
 * Whether a PIN is one that people pick first, and so one that someone
 * guessing tries first: four equal digits ("0000") or a straight run up or
 * down ("1234", "9876"). That's 24 of the 10,000 PINs.
 */
export function isEasyPin(pin: string): boolean {
  if (!isPin(pin)) return false;
  // Each digit is the first plus the same step each time: 0, 1 or -1.
  const first = pin.charCodeAt(0);
  return EASY_STEPS.some((step) =>
    [...pin].every((digit, i) => digit.charCodeAt(0) === first + i * step),
  );
}

const EASY_STEPS = [0, 1, -1];

export type NewPinError = "not-a-pin" | "easy" | "same-as-temporary";

/**
 * Checks the PIN a student chooses to replace their temporary one. Typing it
 * twice is the screen's job; this is the rule the server applies too.
 */
export function checkNewPin(
  newPin: string,
  temporaryPin: string,
): { ok: true; pin: string } | { ok: false; error: NewPinError } {
  const pin = parsePin(newPin);
  if (pin === undefined) return { ok: false, error: "not-a-pin" };
  if (isEasyPin(pin)) return { ok: false, error: "easy" };
  if (pin === parsePin(temporaryPin)) {
    return { ok: false, error: "same-as-temporary" };
  }
  return { ok: true, pin };
}

/** The lockout state kept on the student's row. */
export type PinLockout = {
  failedPinAttempts: number;
  lockedUntil: Date | null;
};

/** No wrong PINs and no lockout: after a right PIN, or a reset. */
export const NO_LOCKOUT: PinLockout = {
  failedPinAttempts: 0,
  lockedUntil: null,
};

/**
 * When the student's lockout ends, or `undefined` if they aren't locked out
 * at `now`. A lockout ends at exactly its time.
 */
export function lockedUntil(state: PinLockout, now: Date): Date | undefined {
  return state.lockedUntil !== null && now < state.lockedUntil
    ? state.lockedUntil
    : undefined;
}

export type WrongPinResult =
  | {
      locked: false;
      state: PinLockout;
      /** How many tries are left, from the 3rd wrong PIN on. */
      triesLeft: number | undefined;
    }
  | { locked: true; state: PinLockout; until: Date };

/**
 * The state after a wrong PIN. Call it only when the student isn't locked out
 * (see `lockedUntil`): tries during a lockout aren't counted.
 *
 * The 5th wrong PIN locks the student out and starts the count again, so the
 * lockout's end gives 5 new tries.
 */
export function afterWrongPin(state: PinLockout, now: Date): WrongPinResult {
  const failures = state.failedPinAttempts + 1;
  if (failures >= MAX_WRONG_PINS) {
    const until = new Date(now.getTime() + LOCKOUT_MINUTES * MINUTE_MS);
    return {
      locked: true,
      state: { failedPinAttempts: 0, lockedUntil: until },
      until,
    };
  }
  return {
    locked: false,
    state: { failedPinAttempts: failures, lockedUntil: null },
    triesLeft:
      failures >= TRIES_LEFT_FROM ? MAX_WRONG_PINS - failures : undefined,
  };
}

/** Whole minutes until `until`, rounded up, so "1" until the very end. */
export function minutesUntil(until: Date, now: Date): number {
  return Math.max(0, Math.ceil((until.getTime() - now.getTime()) / MINUTE_MS));
}
