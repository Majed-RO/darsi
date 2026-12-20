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

type MathTextProps = {
  /** The expression in reading order, as the content build gives it. */
  tokens: readonly MathToken[];
  className?: string;
};

/**
 * The only way to show an expression (ADR 011): its pieces in reading order
 * inside a `<bdi dir="rtl">`, so the first one is drawn rightmost, as the
 * school books write "٢- = ٣ + ٥-". Every number goes through NumberText, so
 * a negative keeps its minus on the right. The browser mirrors brackets and
 * "<" ">" in right-to-left text, which keeps their meaning; an absolute
 * value's bars look the same either way.
 */
export function MathText({ tokens, className }: MathTextProps) {
  return (
    <bdi dir="rtl" className={className}>
      {tokens.map((token, index) => (
        <Fragment key={index}>
          {index > 0 && spaced(tokens[index - 1]!, token) && SPACE}
          <Token token={token} />
        </Fragment>
      ))}
    </bdi>
  );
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
