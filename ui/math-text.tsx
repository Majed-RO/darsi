import { cn } from "cn";
import { Fragment, type ReactNode } from "react";

import type { MathToken, Operator } from "@/domain/content";
import { closesGroup, opensGroup } from "@/domain/math-expression";

import { NumberText } from "./number-text";

const SPACE = " ";

/**
 * The space after a sign. A line may break at the space before a sign but
 * never after it, so a number never leaves the sign before it: no line ends
 * with "٩ +".
 */
const NO_BREAK_SPACE = "\u00A0";

/**
 * How subtraction is drawn: a longer dash than a negative number's minus
 * sign ("-", inside NumberText), as in the school books, so `6 - -5` can't be
 * misread without brackets (ADR 011).
 */
export const SUBTRACTION_SIGN = "−";

const SIGNS: Record<Operator, string> = {
  "+": "+",
  "-": SUBTRACTION_SIGN,
  "×": "×",
  "÷": "÷",
  "=": "=",
  "<": "<",
  ">": ">",
};

/** An absolute value's bar, the same on both sides. */
const BAR = "|";

/**
 * An invisible character that keeps a line from breaking where it stands.
 * Browsers may break a line between a "|" and a digit, unlike after a "(",
 * which would leave an opening bar on one line and its number on the next.
 */
export const WORD_JOINER = "\u2060";

/** The signs that start a new part of an expression. */
const RELATIONS: ReadonlySet<Operator> = new Set(["=", "<", ">"]);

/**
 * How an expression of several pieces is kept on its lines: the whole
 * expression is an inline block, and so is each of its parts. One that fits
 * a line is never split: it moves to the next line whole. One wider than a
 * line takes lines of its own, broken only between its parts, before a
 * relation sign. A part still too wide wraps before one of its signs. What
 * can't break, a sign with the number after it and any text written against
 * them, stays whole even on a line narrower than itself, which a lesson's
 * numbers never meet on a phone: splitting a number's digits, or leaving a
 * sign without its number, would be worse.
 */
const BLOCK = "inline-block";

type MathTextProps = {
  /** The expression in reading order, as the content build gives it. */
  tokens: readonly MathToken[];
  /**
   * Text written against the expression, with no space between: a letter
   * before it, as in «و`-4 < 3`», or punctuation after it, as in
   * «`2 + 3`.». Browsers may break a line on either side of an inline block,
   * even next to a word joiner, so it's drawn inside the first or last part.
   * It may keep its own weight: the period after «**`2 + 3`**.» isn't bold.
   */
  before?: ReactNode;
  after?: ReactNode;
  className?: string;
};

/**
 * The only way to show an expression (ADR 011): its pieces in reading order
 * inside a `<bdi dir="rtl">`, so the first one is drawn rightmost, as the
 * school books write "٢- = ٣ + ٥-". Every number goes through NumberText, so
 * a negative keeps its minus on the right. The browser mirrors brackets and
 * "<" ">" in right-to-left text, which keeps their meaning; an absolute
 * value's bars look the same either way.
 *
 * An expression of several pieces is drawn as a block of parts (`partsOf`,
 * `BLOCK`), so a short one stays on one line, and a line never ends with
 * "٩ +" and starts the next with "٢ = ١١".
 */
export function MathText({ tokens, before, after, className }: MathTextProps) {
  if (tokens.length < 2) {
    return (
      <>
        {before}
        <bdi dir="rtl" className={className}>
          <Pieces tokens={tokens} />
        </bdi>
        {after}
      </>
    );
  }
  const parts = partsOf(tokens);
  return (
    <bdi dir="rtl" className={cn(BLOCK, className)}>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && spaceBetween(parts[index - 1]!.at(-1)!, part[0]!)}
          <span className={BLOCK}>
            {index === 0 && before}
            <Pieces tokens={part} />
            {index === parts.length - 1 && after}
          </span>
        </Fragment>
      ))}
    </bdi>
  );
}

/**
 * An expression's parts, in reading order: each relation sign starts a new
 * one, so "9 + 2 = 11" is "9 + 2" and "= 11".
 */
export function partsOf(tokens: readonly MathToken[]): MathToken[][] {
  const parts: MathToken[][] = [];
  for (const token of tokens) {
    const relation = token.type === "operator" && RELATIONS.has(token.operator);
    const part = parts.at(-1);
    if (part === undefined || relation) parts.push([token]);
    else part.push(token);
  }
  return parts;
}

/** Pieces of an expression, spaced as they're written. */
function Pieces({ tokens }: { tokens: readonly MathToken[] }) {
  return tokens.map((token, index) => (
    <Fragment key={index}>
      {index > 0 && spaceBetween(tokens[index - 1]!, token)}
      <Token token={token} />
    </Fragment>
  ));
}

/**
 * The space between two pieces: none inside brackets and bars, "(2 + 3)";
 * after a sign, one that a line can't break at; a plain one otherwise.
 */
function spaceBetween(previous: MathToken, token: MathToken): string {
  if (opensGroup(previous) || closesGroup(token)) return "";
  return previous.type === "operator" ? NO_BREAK_SPACE : SPACE;
}

function Token({ token }: { token: MathToken }) {
  switch (token.type) {
    case "number":
      return <NumberText value={token.value} />;
    case "bracket":
      return token.bracket;
    case "bar":
      // A small gap inside each bar, or "|١|" looks like three of the same.
      return token.side === "open" ? (
        <span className="me-[0.15em]">
          {BAR}
          {WORD_JOINER}
        </span>
      ) : (
        <span className="ms-[0.15em]">{BAR}</span>
      );
    case "operator":
      return token.operator === "-" ? (
        <span className="font-bold">{SIGNS[token.operator]}</span>
      ) : (
        SIGNS[token.operator]
      );
  }
}
