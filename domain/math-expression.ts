// Expressions as content authors write them (ADR 007, ADR 011): Western
// digits, in reading order, such as "4 + -7 = -3" or "(2 + 3) × 4". The app
// draws them right to left in Arabic-Indic digits.
//
// "-" means two things, told apart by spacing alone:
//   - attached to the digits after it, it makes a negative number: "-7";
//   - with a space on each side, it's subtraction: "6 - 5".
// Anything else ("6-5", "- 5") is refused, so no expression can be read two
// ways. The app draws subtraction differently from a negative sign.
//
// "|" on both sides of a number or an expression is its absolute value:
// "|-3|", "|4 - 9|". The two bars look the same, so bars inside bars are
// refused: "|2 + |3| + 4|" could be read two ways.

import type { MathToken, Operator } from "./content";

export type MathError =
  /** Nothing but spaces. */
  | "empty"
  /** A character that's not a digit, a sign, a bracket, a bar or a space. */
  | "unexpected-character"
  /** A "-" that's neither attached to a number nor spaced as subtraction. */
  | "unclear-minus"
  /** "-0", which isn't a different number from 0. */
  | "negative-zero"
  /** A number too large to be exact. */
  | "number-too-large"
  /** A sign, bracket or bar where a number should be, or nothing at the end. */
  | "missing-number"
  /** Two numbers, or a number and a bracket or bar, with no sign between them. */
  | "missing-operator"
  /** A ")" without its "(", or a "(" not closed where it should be. */
  | "unbalanced-brackets"
  /** A bar without its pair, or not closed where it should be. */
  | "unbalanced-bars"
  /** An absolute value inside another. */
  | "nested-bars";

export type ParsedMath =
  | { ok: true; tokens: MathToken[] }
  /** `at` is the position in the source where the problem is. */
  | { ok: false; error: MathError; at: number };

const OPERATOR_SIGNS: ReadonlySet<string> = new Set([
  "+",
  "×",
  "÷",
  "=",
  "<",
  ">",
]);

const isDigit = (char: string | undefined) =>
  char !== undefined && char >= "0" && char <= "9";

const isSpace = (char: string | undefined) => char === " ";

/** Whether a token opens a bracket or an absolute value. */
export const opensGroup = (token: MathToken) =>
  (token.type === "bracket" && token.bracket === "(") ||
  (token.type === "bar" && token.side === "open");

/** Whether a token closes a bracket or an absolute value. */
export const closesGroup = (token: MathToken) =>
  (token.type === "bracket" && token.bracket === ")") ||
  (token.type === "bar" && token.side === "close");

/** Whether a number, or something that stands for one, may start here. */
const startsNumber = (token: MathToken | undefined) =>
  token !== undefined && (token.type === "number" || opensGroup(token));

/** Whether a number, or something that stands for one, ends here. */
const endsNumber = (token: MathToken | undefined) =>
  token !== undefined && (token.type === "number" || closesGroup(token));

type Located = { token: MathToken; at: number };

/** Reads an expression; see the file's comment for what it accepts. */
export function parseMath(source: string): ParsedMath {
  const read = tokenize(source);
  if (!read.ok) return read;
  if (read.tokens.length === 0) return { ok: false, error: "empty", at: 0 };
  return checkOrder(read.tokens, source.length);
}

function tokenize(
  source: string,
):
  | { ok: true; tokens: Located[] }
  | { ok: false; error: MathError; at: number } {
  const tokens: Located[] = [];
  let openBars = 0;
  let i = 0;

  /** Reads the digits from `start`, as a number with the given sign. */
  const readNumber = (start: number, sign: 1 | -1, at: number) => {
    let end = start;
    while (isDigit(source[end])) end += 1;
    const value = sign * Number(source.slice(start, end));
    i = end;
    if (!Number.isSafeInteger(value)) {
      return { error: "number-too-large" as const, at };
    }
    if (Object.is(value, -0)) return { error: "negative-zero" as const, at };
    tokens.push({ token: { type: "number", value }, at });
    return undefined;
  };

  while (i < source.length) {
    const char = source[i];
    const before = source[i - 1];
    const after = source[i + 1];
    const previous = tokens.at(-1)?.token;

    if (isSpace(char)) {
      i += 1;
    } else if (isDigit(char)) {
      const problem = readNumber(i, 1, i);
      if (problem) return { ok: false, ...problem };
    } else if (char === "-") {
      // "6-5", "(2 + 3)-4" and "|2|-4" could be meant either way.
      const touchesNumber = !isSpace(before) && endsNumber(previous);
      if (isDigit(after) && !touchesNumber) {
        const problem = readNumber(i + 1, -1, i);
        if (problem) return { ok: false, ...problem };
      } else if (isSpace(before) && isSpace(after)) {
        tokens.push({ token: { type: "operator", operator: "-" }, at: i });
        i += 1;
      } else {
        return { ok: false, error: "unclear-minus", at: i };
      }
    } else if (char !== undefined && OPERATOR_SIGNS.has(char)) {
      const operator = char as Operator;
      tokens.push({ token: { type: "operator", operator }, at: i });
      i += 1;
    } else if (char === "(" || char === ")") {
      tokens.push({ token: { type: "bracket", bracket: char }, at: i });
      i += 1;
    } else if (char === "|") {
      // A bar closes the open one once it has a number, and opens otherwise.
      const closes = openBars > 0 && endsNumber(previous);
      openBars += closes ? -1 : 1;
      const side = closes ? "close" : "open";
      tokens.push({ token: { type: "bar", side }, at: i });
      i += 1;
    } else {
      return { ok: false, error: "unexpected-character", at: i };
    }
  }
  return { ok: true, tokens };
}

/**
 * Checks that numbers and signs alternate, starting and ending with a number,
 * and that brackets and bars pair up around whole expressions.
 */
function checkOrder(located: Located[], end: number): ParsedMath {
  let wantNumber = true;
  /** The brackets and bars still open, the innermost last. */
  const open: ("bracket" | "bar")[] = [];
  const unbalanced = (kind: "bracket" | "bar", at: number): ParsedMath => ({
    ok: false,
    error: kind === "bracket" ? "unbalanced-brackets" : "unbalanced-bars",
    at,
  });

  for (const [i, { token, at }] of located.entries()) {
    const next = located[i + 1]?.token;
    if (wantNumber) {
      if (token.type === "number") {
        wantNumber = false;
      } else if (token.type !== "operator" && opensGroup(token)) {
        if (token.type === "bar" && open.includes("bar")) {
          // "||" and "|2 + |" only lack a number.
          const error = startsNumber(next) ? "nested-bars" : "missing-number";
          return { ok: false, error, at };
        }
        open.push(token.type);
      } else {
        return { ok: false, error: "missing-number", at };
      }
    } else if (token.type === "operator") {
      wantNumber = true;
    } else if (token.type !== "number" && closesGroup(token)) {
      const innermost = open.pop();
      if (innermost !== token.type) {
        // "(|2)|" leaves the bar open, and "|2)|" never opened the bracket.
        const leftOpen = innermost && open.includes(token.type);
        return unbalanced(leftOpen ? innermost : token.type, at);
      }
    } else if (token.type === "bar" && !startsNumber(next)) {
      // "2|": a bar with nothing to close, and nothing after it to open for.
      return unbalanced("bar", at);
    } else {
      return { ok: false, error: "missing-operator", at };
    }
  }
  if (wantNumber) return { ok: false, error: "missing-number", at: end };
  const unclosed = open.at(-1);
  if (unclosed) return unbalanced(unclosed, end);
  return { ok: true, tokens: located.map(({ token }) => token) };
}

/**
 * Writes tokens back as an author would: one space around each sign, none
 * inside brackets or bars. `parseMath` reads it back to the same tokens.
 */
export function mathToSource(tokens: readonly MathToken[]): string {
  let source = "";
  for (const token of tokens) {
    switch (token.type) {
      case "number":
        source += String(token.value);
        break;
      case "operator":
        source += ` ${token.operator} `;
        break;
      case "bracket":
        source += token.bracket;
        break;
      case "bar":
        source += "|";
    }
  }
  return source;
}
