// Students' PINs. A PIN is 4 digits, shown and typed in Western digits, like
// sign-in codes (ADR 011). The teacher only ever gets a temporary PIN, shown
// once; the student replaces it with their own at the first sign-in.

import { type RandomInt, randomDigits } from "./random";

export const PIN_LENGTH = 4;

/** A new temporary PIN for a student: 4 random digits. */
export function newTemporaryPin(random: RandomInt): string {
  return randomDigits(PIN_LENGTH, random);
}
