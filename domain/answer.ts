// Answers (ADR 007): the kinds of answer a question can ask for, how a typed
// whole number is read, and how an answer is written into an attempt.
//
// A student types a whole number on Darsi's keypad, or taps a button: a
// comparison sign, true or false, or one of a few options. An attempt stores
// the answer as text, so it's read back the same way on the server.

import { toWesternDigits } from "./digits.ts";

export const ANSWER_KINDS = [
  "number",
  "compare",
  "true-false",
  "choice",
] as const;

export type AnswerKind = (typeof ANSWER_KINDS)[number];

/** The signs of a comparison question, as its buttons show them. */
export const COMPARE_SIGNS = ["<", "=", ">"] as const;

export type CompareSign = (typeof COMPARE_SIGNS)[number];

/**
 * What an answer of each kind is: a whole number; a sign; true or false; or,
 * for a choice, the option's position in the template's list (from 0), not
 * where it was shown, since the options are shown in a shuffled order.
 */
export type AnswerOf = {
  number: number;
  compare: CompareSign;
  "true-false": boolean;
  choice: number;
};

export type Answer = AnswerOf[AnswerKind];

/**
 * What an attempt stores when the student said they don't know: not an answer
 * of any kind, so it's never read as a number, a sign or an option. Only the
 * diagnostic offers it (ADR 020).
 */
export const DIDNT_KNOW = "didnt-know";

/** What a student gives a question: an answer, or that they don't know. */
export type Given = Answer | typeof DIDNT_KNOW;

export type TypedNumber =
  | { ok: true; value: number }
  /** "empty": nothing typed, which isn't a wrong answer but no answer. */
  | { ok: false; reason: "empty" | "not-a-number" };

// Every way a phone may type a minus or a plus sign, and characters that
// change nothing: spaces, and the invisible marks that set text direction.
const MINUS_SIGNS = /[-‐‑‒–—−﹣－]/g;
const PLUS_SIGNS = /[+﬩﹢＋]/g;
const IGNORED = /[\s؜​-‏‪-‮⁦-⁩﻿]/g;

/**
 * A sign first or last, then digits. The sign may come last because the
 * school books draw a negative number with its minus on the right ("٥-").
 */
const WHOLE_NUMBER = /^(?:([-+])?([0-9]+)|([0-9]+)(-))$/;

/** Reads a whole number typed in any digit script, with any minus sign. */
export function readTypedNumber(input: string): TypedNumber {
  const text = toWesternDigits(input)
    .replace(IGNORED, "")
    .replace(MINUS_SIGNS, "-")
    .replace(PLUS_SIGNS, "+");
  if (text === "") return { ok: false, reason: "empty" };
  const match = WHOLE_NUMBER.exec(text);
  if (!match) return { ok: false, reason: "not-a-number" };
  const negative = match[1] === "-" || match[4] === "-";
  const digits = match[2] ?? match[3] ?? "";
  const size = Number(digits);
  if (!Number.isSafeInteger(size)) return { ok: false, reason: "not-a-number" };
  // 0 - 0 is 0, so a typed "-0" is 0, never JavaScript's -0.
  return { ok: true, value: negative && size !== 0 ? -size : size };
}

/** Whether `value` is an answer of the given kind. */
export function isAnswerOf<K extends AnswerKind>(
  kind: K,
  value: unknown,
): value is AnswerOf[K] {
  switch (kind) {
    case "number":
      return Number.isSafeInteger(value) && !Object.is(value, -0);
    case "compare":
      return COMPARE_SIGNS.includes(value as CompareSign);
    case "true-false":
      return typeof value === "boolean";
    case "choice":
      return Number.isSafeInteger(value) && (value as number) >= 0;
  }
  return false;
}

/** What a student gave a question, as an attempt stores it. */
export function encodeAnswer(kind: AnswerKind, given: Given): string {
  if (given === DIDNT_KNOW) return given;
  if (!isAnswerOf(kind, given)) {
    throw new TypeError(`Not a ${kind} answer: ${String(given)}`);
  }
  return String(given);
}

/**
 * Reads back an answer that `encodeAnswer` wrote, or `undefined` for any
 * other text (`DIDNT_KNOW` included, which is no answer): the server only
 * accepts answers written that way.
 */
export function decodeAnswer<K extends AnswerKind>(
  kind: K,
  text: string,
): AnswerOf[K] | undefined {
  let value: unknown;
  if (kind === "compare") value = text;
  else if (kind === "true-false") {
    value = text === "true" ? true : text === "false" ? false : undefined;
  } else {
    value = /^(?:0|-?[1-9][0-9]*)$/.test(text) ? Number(text) : undefined;
  }
  return isAnswerOf(kind, value) ? value : undefined;
}
