// The texts of item templates (ADR 007): a question, its options, hints,
// misconception messages and worked solutions, written as data so the build
// can check them and a person can review them.
//
// A text is written like a line of a lesson: math in backticks, bold between
// "**", and no digit outside math, so every number goes through the app's
// number display. Inside math, "{name}" stands for one of the item's numbers:
//
//   "ما ناتج `{a} + {b} × {c}`؟"   with a = 2, b = 3, c = 4
//
// becomes the line "ما ناتج ", then the math 2 + 3 × 4, then "؟". A negative
// value fills in attached to its digits (`{a} - {b}` with b = -3 gives
// `5 - -3`), so it's never mistaken for subtraction.

import type { Inline, Line } from "./content";
import { parseMath } from "./math-expression.ts";

/** The numbers a text's placeholders may name. */
export type TextValues = Readonly<Record<string, number>>;

export class TextError extends Error {
  override name = "TextError";
}

/** The name inside "{…}": a letter, then letters and digits. */
const PLACEHOLDER = /\{([^{}]*)\}/g;
const PLACEHOLDER_NAME = /^[A-Za-z][A-Za-z0-9]*$/;
const DIGIT = /\p{Nd}/u;

type Plain = { type: "text"; text: string } | { type: "math"; source: string };
type Part = Plain | { type: "strong"; children: Plain[] };

/** Splits a text into plain text, math and bold, or says what's wrong. */
function split(text: string): Part[] {
  const parts: Part[] = [];
  let bold: Plain[] | undefined;
  let i = 0;

  const add = (part: Plain) => (bold ?? parts).push(part);

  while (i < text.length) {
    if (text.startsWith("**", i)) {
      if (bold) {
        if (bold.length === 0) throw new TextError("bold text is empty");
        parts.push({ type: "strong", children: bold });
        bold = undefined;
      } else {
        bold = [];
      }
      i += 2;
    } else if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end === -1)
        throw new TextError("math is opened with ` and never closed");
      add({ type: "math", source: text.slice(i + 1, end) });
      i = end + 1;
    } else {
      let end = i;
      while (
        end < text.length &&
        text[end] !== "`" &&
        !text.startsWith("**", end)
      ) {
        end += 1;
      }
      const plain = text.slice(i, end);
      if (DIGIT.test(plain)) {
        throw new TextError(
          `a digit outside math, in "${plain.trim()}": put numbers in backticks`,
        );
      }
      if (/[{}]/.test(plain)) {
        throw new TextError(
          `a placeholder outside math, in "${plain.trim()}": put it in backticks`,
        );
      }
      add({ type: "text", text: plain });
      i = end;
    }
  }
  if (bold) throw new TextError("bold text is opened with ** and never closed");
  if (parts.every((part) => part.type === "text" && part.text.trim() === "")) {
    throw new TextError("the text is empty");
  }
  return parts;
}

/** The placeholder names in a piece of math, checked for their spelling. */
function namesIn(source: string): string[] {
  return [...source.matchAll(PLACEHOLDER)].map(([, name = ""]) => {
    if (!PLACEHOLDER_NAME.test(name)) {
      throw new TextError(
        `"{${name}}" isn't a placeholder: use a name such as {a} or {sum}`,
      );
    }
    return name;
  });
}

type PlainInline = Extract<Inline, { type: "text" | "math" }>;

function fillMath(source: string, values: TextValues): PlainInline {
  namesIn(source);
  const filled = source.replace(PLACEHOLDER, (_, name: string) => {
    // Only the values' own names: `{toString}` names no number.
    const value = Object.hasOwn(values, name) ? values[name] : undefined;
    if (value === undefined)
      throw new TextError(`"{${name}}" names no number of this item`);
    if (!Number.isSafeInteger(value)) {
      throw new TextError(
        `"{${name}}" is ${value}, which isn't a whole number`,
      );
    }
    return String(value);
  });
  const parsed = parseMath(filled);
  if (!parsed.ok) {
    throw new TextError(
      `the math \`${source}\` gives \`${filled}\`, which can't be read (${parsed.error})`,
    );
  }
  return { type: "math", tokens: parsed.tokens };
}

function fillPlain(part: Plain, values: TextValues): PlainInline {
  return part.type === "math" ? fillMath(part.source, values) : part;
}

/**
 * Checks a text without numbers: its syntax, and every placeholder's spelling.
 * Math is tried with 1 for every placeholder, which catches most mistakes;
 * the template tests fill it with real numbers.
 *
 * @returns the names of the placeholders it uses.
 * @throws {TextError} saying what's wrong.
 */
export function placeholdersOf(text: string): Set<string> {
  const names = new Set<string>();
  for (const part of split(text)) {
    for (const plain of part.type === "strong" ? part.children : [part]) {
      if (plain.type !== "math") continue;
      const inMath = namesIn(plain.source);
      for (const name of inMath) names.add(name);
      fillMath(
        plain.source,
        Object.fromEntries(inMath.map((name) => [name, 1])),
      );
    }
  }
  return names;
}

/**
 * Fills a text's placeholders and turns it into a line, ready to show.
 *
 * @throws {TextError} if the text is malformed, names a number the item
 * doesn't have, or its math can't be read once filled.
 */
export function fillText(text: string, values: TextValues): Line {
  return split(text).map((part) =>
    part.type === "strong"
      ? {
          type: "strong",
          children: part.children.map((child) => fillPlain(child, values)),
        }
      : fillPlain(part, values),
  );
}
