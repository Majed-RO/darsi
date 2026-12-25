// Students' sign-in codes. Each student has their own code: 8 random digits,
// unique across Darsi, that never change. A code is a code, not an amount, so
// it's shown in Western digits, in two groups of four ("4829 1735"), read left
// to right (ADR 011). The number means nothing by itself; the server stores
// it on the student's row.

import { toWesternDigits } from "./digits.ts";
import { type RandomInt, randomDigits } from "./random.ts";

export const SIGN_IN_CODE_LENGTH = 8;

const SIGN_IN_CODE = /^[0-9]{8}$/;

/**
 * Spaces of every kind and the invisible marks that fix text direction: a
 * code copied from a message or a web page often carries them.
 */
const SEPARATORS = /[\s\p{Cf}]/gu;

/** A new random code. The server checks that no other student has it. */
export function newSignInCode(random: RandomInt): string {
  return randomDigits(SIGN_IN_CODE_LENGTH, random);
}

/** Whether `value` is a code as stored: exactly 8 Western digits. */
export function isSignInCode(value: string): boolean {
  return SIGN_IN_CODE.test(value);
}

/**
 * A stored code as it's shown: "4829 1735".
 *
 * @throws {RangeError} if `code` isn't a stored code; that's a bug upstream.
 */
export function formatSignInCode(code: string): string {
  if (!isSignInCode(code)) {
    throw new RangeError(`Not a sign-in code: ${JSON.stringify(code)}`);
  }
  return `${code.slice(0, 4)} ${code.slice(4)}`;
}

/**
 * A typed or pasted code as stored, or `undefined` if it isn't one. Digits
 * can be in any script (Arabic-Indic, Persian or Western), with spaces
 * anywhere: "٤٨٢٩ ١٧٣٥" gives "48291735".
 */
export function parseSignInCode(typed: string): string | undefined {
  const code = toWesternDigits(typed.replace(SEPARATORS, ""));
  return isSignInCode(code) ? code : undefined;
}
