import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { MathToken } from "@/domain/content";
import { parseMath } from "@/domain/math-expression";

import { MathText, partsOf, SUBTRACTION_SIGN, WORD_JOINER } from "./math-text";

/** An expression's tokens, written as in a lesson's backticks. */
function tokensOf(source: string): MathToken[] {
  const parsed = parseMath(source);
  if (!parsed.ok) throw new Error(`Not an expression: ${source}`);
  return parsed.tokens;
}

/** The markup for an expression written as in a lesson's backticks. */
function render(
  source: string,
  props: { className?: string; before?: string; after?: string } = {},
): string {
  return renderToStaticMarkup(
    createElement(MathText, { tokens: tokensOf(source), ...props }),
  );
}

/** A single number or sign, isolated right to left. */
const expression = (html: string, className?: string) =>
  `<bdi dir="rtl"${className ? ` class="${className}"` : ""}>${html}</bdi>`;
/**
 * An expression of several pieces, isolated right to left: a block a line
 * can't break inside, unless it's wider than the line.
 */
const block = (html: string, className?: string) =>
  expression(html, `inline-block${className ? ` ${className}` : ""}`);
/** One of its parts, a block of its own. */
const part = (html: string) => `<span class="inline-block">${html}</span>`;
/** A number, as NumberText draws it. */
const number = (digits: string) => `<bdi dir="rtl">${digits}</bdi>`;

/** The space after a sign, which a line can't break at. */
const KEEP = "\u00A0";
const SUBTRACTION = `<span class="font-bold">${SUBTRACTION_SIGN}</span>`;
const BAR_OPEN = `<span class="me-[0.15em]">|${WORD_JOINER}</span>`;
const BAR_CLOSE = '<span class="ms-[0.15em]">|</span>';

describe("MathText", () => {
  it("isolates the expression right to left, in reading order, every number through NumberText", () => {
    expect(render("4 + -7 = -3")).toBe(
      block(
        `${part(`${number("٤")} +${KEEP}${number("-٧")}`)} ${part(`=${KEEP}${number("-٣")}`)}`,
      ),
    );
  });

  it("puts a space before each sign that a line may break at, and one after it that it can't", () => {
    const html = render("9 + 2 = 11");
    expect(html).toContain(` +${KEEP}`);
    expect(html).toContain(`</span> <span class="inline-block">=${KEEP}`);
    expect(html).not.toMatch(/[+=] /u);
  });

  it("draws subtraction with its own sign, never a negative number's minus", () => {
    expect(render("-2 - 3")).toBe(
      block(part(`${number("-٢")} ${SUBTRACTION}${KEEP}${number("٣")}`)),
    );
    expect(SUBTRACTION_SIGN).not.toBe("-");
  });

  it("puts no space inside brackets", () => {
    expect(render("(2 + 3) × 4")).toBe(
      block(
        part(`(${number("٢")} +${KEEP}${number("٣")}) ×${KEEP}${number("٤")}`),
      ),
    );
  });

  it("draws an absolute value's bars with a small gap inside, and no space", () => {
    const minusThree = `${BAR_OPEN}${number("-٣")}${BAR_CLOSE}`;
    expect(render("|-3| + 2")).toBe(
      block(part(`${minusThree} +${KEEP}${number("٢")}`)),
    );
    expect(render("(2 + |-3|) × 4")).toBe(
      block(
        part(`(${number("٢")} +${KEEP}${minusThree}) ×${KEEP}${number("٤")}`),
      ),
    );
  });

  it("shows every other sign as it is", () => {
    expect(render("6 ÷ 3 < 4")).toBe(
      block(
        `${part(`${number("٦")} ÷${KEEP}${number("٣")}`)} ${part(`&lt;${KEEP}${number("٤")}`)}`,
      ),
    );
    expect(render("4 > 6 ÷ 3")).toBe(
      block(
        `${part(number("٤"))} ${part(`&gt;${KEEP}${number("٦")} ÷${KEEP}${number("٣")}`)}`,
      ),
    );
  });

  it("draws a single number or sign as it is, with no parts", () => {
    expect(render("-5")).toBe(expression(number("-٥")));
    const tokens: MathToken[] = [{ type: "operator", operator: "<" }];
    expect(renderToStaticMarkup(createElement(MathText, { tokens }))).toBe(
      expression("&lt;"),
    );
  });

  it("draws the text written against an expression inside its first and last parts", () => {
    expect(render("-4 < 3", { before: "و", after: "،" })).toBe(
      block(
        `${part(`و${number("-٤")}`)} ${part(`&lt;${KEEP}${number("٣")}،`)}`,
      ),
    );
    expect(render("2 + 3", { before: "(", after: ")." })).toBe(
      block(part(`(${number("٢")} +${KEEP}${number("٣")}).`)),
    );
  });

  it("leaves the text written against a single number beside it, as before", () => {
    expect(render("5", { before: "و", after: "." })).toBe(
      `و${expression(number("٥"))}.`,
    );
  });

  it("passes the class name on", () => {
    expect(render("5", { className: "text-lg" })).toBe(
      expression(number("٥"), "text-lg"),
    );
    expect(render("2 + 3", { className: "text-lg" })).toBe(
      block(part(`${number("٢")} +${KEEP}${number("٣")}`), "text-lg"),
    );
  });
});

describe("partsOf", () => {
  /** Each part written back as its pieces. */
  const parts = (source: string) =>
    partsOf(tokensOf(source)).map((part) =>
      part.map((token) =>
        token.type === "number"
          ? token.value
          : token.type === "operator"
            ? token.operator
            : token.type === "bracket"
              ? token.bracket
              : "|",
      ),
    );

  it("starts a new part at each relation sign", () => {
    expect(parts("9 + 2 = 11")).toEqual([
      [9, "+", 2],
      ["=", 11],
    ]);
    expect(parts("-12 + 6 = -6 < 0")).toEqual([
      [-12, "+", 6],
      ["=", -6],
      ["<", 0],
    ]);
  });

  it("keeps every other sign, bracket and bar inside its part", () => {
    expect(parts("(4 + -7) × 2 - |-3|")).toEqual([
      ["(", 4, "+", -7, ")", "×", 2, "-", "|", -3, "|"],
    ]);
    expect(parts("|-3| = |3|")).toEqual([
      ["|", -3, "|"],
      ["=", "|", 3, "|"],
    ]);
  });

  it("makes a single piece one part", () => {
    expect(parts("5")).toEqual([[5]]);
    expect(partsOf([])).toEqual([]);
  });
});
