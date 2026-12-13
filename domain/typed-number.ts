// What a student types on the answer keypad: digits, and whether the number
// is negative. The keypad's minus key turns the sign on and off instead of
// typing a character, so what's typed is always a number, or nothing yet:
// a child can't type "--5" or "5-5".
//
// Example: "٥", then the minus key, then "٣" is -53, shown "٥٣-".

import { toArabicIndicDigits } from "./digits.ts";

/** Enough digits for any answer a question asks for. */
export const MAX_TYPED_DIGITS = 6;

export type TypedNumber = {
  /** Western digits, as typed; never a leading zero before another digit. */
  digits: string;
  negative: boolean;
};

export const NOTHING_TYPED: TypedNumber = { digits: "", negative: false };

const DIGIT = /^[0-9]$/;

/** After a digit key: the digit added, unless the number is full. */
export function typeDigit(typed: TypedNumber, digit: string): TypedNumber {
  if (!DIGIT.test(digit)) throw new RangeError(`Not a digit: ${digit}`);
  if (typed.digits === "0") return { ...typed, digits: digit };
  if (typed.digits.length >= MAX_TYPED_DIGITS) return typed;
  return { ...typed, digits: typed.digits + digit };
}

/** After the minus key: the sign turned the other way. */
export function toggleMinus(typed: TypedNumber): TypedNumber {
  return { ...typed, negative: !typed.negative };
}

/** After the delete key: the last digit gone, then the sign. */
export function deleteLast(typed: TypedNumber): TypedNumber {
  if (typed.digits !== "") {
    return { ...typed, digits: typed.digits.slice(0, -1) };
  }
  return NOTHING_TYPED;
}

/** The number typed, or undefined while no digit is. "-0" is 0. */
export function typedValue(typed: TypedNumber): number | undefined {
  if (typed.digits === "") return undefined;
  const size = Number(typed.digits);
  return typed.negative && size !== 0 ? -size : size;
}

/**
 * What the answer field shows, in Arabic-Indic digits with the minus first,
 * to be drawn right to left like every number, so it appears on the right
 * ("٥-"). Unlike a finished number, it keeps a minus typed before any digit,
 * or on a zero, so the student sees the key worked.
 */
export function typedText(typed: TypedNumber): string {
  return (typed.negative ? "-" : "") + toArabicIndicDigits(typed.digits);
}
