import { Fragment } from "react";

import type { MathToken, Operator } from "@/domain/content";
import { closesGroup, opensGroup } from "@/domain/math-expression";

import { NumberText } from "./number-text";

const SPACE = " ";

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

/** The signs a line may break before, inside an expression. */
const RELATIONS: ReadonlySet<Operator> = new Set(["=", "<", ">"]);

/**
 * Each part of an expression stays on one line, so a line can break inside
 * an expression only between parts, before a relation sign. A part too wide
 * for a whole line still wraps, at its spaces, rather than leave the screen:
 * an inline block is as wide as its line at most.
 */
const PART = "inline-block";

type MathTextProps = {
  /** The expression in reading order, as the content build gives it. */
  tokens: readonly MathToken[];
  /**
   * Text written against the expression, with no space between: a letter
   * before it, as in «و`-4 < 3`», or punctuation after it, as in
   * «`2 + 3`.». Browsers may break a line on either side of an inline block,
   * even next to a word joiner, so it's drawn inside the first or last part.
   */
  before?: string;
  after?: string;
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
 * An expression of several pieces is drawn in parts (`partsOf`), so a line
 * never ends with "٩ +" and starts the next with "٢ = ١١".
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
    <bdi dir="rtl" className={className}>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && spaced(parts[index - 1]!.at(-1)!, part[0]!) && SPACE}
          <span className={PART}>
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
      {index > 0 && spaced(tokens[index - 1]!, token) && SPACE}
      <Token token={token} />
    </Fragment>
  ));
}

/** A space between two pieces, except inside brackets and bars: "(2 + 3)". */
function spaced(previous: MathToken, token: MathToken): boolean {
  return !opensGroup(previous) && !closesGroup(token);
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
