import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { type MathToken, OPERATORS } from "./content";
import { mathToSource, parseMath } from "./math-expression";

const num = (value: number): MathToken => ({ type: "number", value });
const op = (operator: (typeof OPERATORS)[number]): MathToken => ({
  type: "operator",
  operator,
});
const open: MathToken = { type: "bracket", bracket: "(" };
const close: MathToken = { type: "bracket", bracket: ")" };
const barOpen: MathToken = { type: "bar", side: "open" };
const barClose: MathToken = { type: "bar", side: "close" };

function tokensOf(source: string): MathToken[] {
  const parsed = parseMath(source);
  if (!parsed.ok) throw new Error(`${parsed.error} at ${parsed.at}`);
  return parsed.tokens;
}

describe("parseMath", () => {
  it("reads numbers and signs in reading order", () => {
    expect(tokensOf("4 + -7 = -3")).toEqual([
      num(4),
      op("+"),
      num(-7),
      op("="),
      num(-3),
    ]);
  });

  it("reads a lone number, negative or not", () => {
    expect(tokensOf("5")).toEqual([num(5)]);
    expect(tokensOf("-5")).toEqual([num(-5)]);
    expect(tokensOf("0")).toEqual([num(0)]);
  });

  it("reads a minus with a space on each side as subtraction", () => {
    expect(tokensOf("6 - 5")).toEqual([num(6), op("-"), num(5)]);
    expect(tokensOf("-6 - -5")).toEqual([num(-6), op("-"), num(-5)]);
  });

  it("reads brackets, × and ÷", () => {
    expect(tokensOf("(2 + 3) × 4")).toEqual([
      open,
      num(2),
      op("+"),
      num(3),
      close,
      op("×"),
      num(4),
    ]);
    expect(tokensOf("12 ÷ (-3)")).toEqual([
      num(12),
      op("÷"),
      open,
      num(-3),
      close,
    ]);
  });

  it("reads comparisons", () => {
    expect(tokensOf("-5 < 3")).toEqual([num(-5), op("<"), num(3)]);
    expect(tokensOf("3 > -5")).toEqual([num(3), op(">"), num(-5)]);
  });

  it("reads bars around a number or an expression, each with its side", () => {
    expect(tokensOf("|-3| = 3")).toEqual([
      barOpen,
      num(-3),
      barClose,
      op("="),
      num(3),
    ]);
    expect(tokensOf("|4 - 9|")).toEqual([
      barOpen,
      num(4),
      op("-"),
      num(9),
      barClose,
    ]);
  });

  it("reads bars inside brackets, and brackets inside bars", () => {
    expect(tokensOf("(|-3| + 2) × 4")).toEqual([
      open,
      barOpen,
      num(-3),
      barClose,
      op("+"),
      num(2),
      close,
      op("×"),
      num(4),
    ]);
    expect(tokensOf("|(2 - 5) × 4|")).toEqual([
      barOpen,
      open,
      num(2),
      op("-"),
      num(5),
      close,
      op("×"),
      num(4),
      barClose,
    ]);
  });

  it("tells two absolute values side by side from one inside another", () => {
    expect(tokensOf("|2| + |-3|")).toEqual([
      barOpen,
      num(2),
      barClose,
      op("+"),
      barOpen,
      num(-3),
      barClose,
    ]);
  });

  it("reads a minus after a closing bar as after a bracket", () => {
    expect(tokensOf("|3| - 3")).toEqual([
      barOpen,
      num(3),
      barClose,
      op("-"),
      num(3),
    ]);
    expect(tokensOf("|3| - -3").at(-1)).toEqual(num(-3));
  });

  it("doesn't mind spacing around the other signs, brackets and bars", () => {
    expect(tokensOf("( 2+3 )×4")).toEqual(tokensOf("(2 + 3) × 4"));
    expect(tokensOf("| -3 |+2")).toEqual(tokensOf("|-3| + 2"));
  });

  it.each([
    ["", "empty", 0],
    ["   ", "empty", 0],
    ["6-5", "unclear-minus", 1],
    ["6 -5", "missing-operator", 2],
    ["6- 5", "unclear-minus", 1],
    ["- 5", "unclear-minus", 0],
    ["(2 + 3)-4", "unclear-minus", 7],
    ["--5", "unclear-minus", 0],
    ["-(2 + 3)", "unclear-minus", 0],
    ["-0", "negative-zero", 0],
    ["99999999999999999", "number-too-large", 0],
    ["2 * 3", "unexpected-character", 2],
    ["2.5", "unexpected-character", 1],
    ["٤ + ٣", "unexpected-character", 0],
    ["4 +", "missing-number", 3],
    ["+ 4", "missing-number", 0],
    ["4 + × 3", "missing-number", 4],
    ["()", "missing-number", 1],
    ["4 5", "missing-operator", 2],
    ["4 (5)", "missing-operator", 2],
    ["(4 + 5", "unbalanced-brackets", 6],
    ["4 + 5)", "unbalanced-brackets", 5],
    ["|3|-3", "unclear-minus", 3],
    ["|3| -3", "missing-operator", 4],
    ["-|3|", "unclear-minus", 0],
    ["||", "missing-number", 1],
    ["|", "missing-number", 1],
    ["|2 + |", "missing-number", 5],
    ["2 |3|", "missing-operator", 2],
    ["|2| |3|", "missing-operator", 4],
    ["|2| 3", "missing-operator", 4],
    ["|3", "unbalanced-bars", 2],
    ["3|", "unbalanced-bars", 1],
    ["|3||", "unbalanced-bars", 3],
    ["(|2)|", "unbalanced-bars", 3],
    ["|(2|)", "unbalanced-brackets", 3],
    ["|2)|", "unbalanced-brackets", 2],
    ["||3||", "nested-bars", 1],
    ["|2 + |3| + 4|", "nested-bars", 5],
    ["|(2 + |3|)|", "nested-bars", 6],
  ])("refuses %j: %s at %i", (source, error, at) => {
    expect(parseMath(source)).toEqual({ ok: false, error, at });
  });
});

const number = fc
  .integer({ min: -10_000, max: 10_000 })
  .map((value) => [num(value)]);

/** Operands with signs between them. */
const joined = (operand: fc.Arbitrary<MathToken[]>) =>
  fc
    .tuple(
      operand,
      fc.array(fc.tuple(fc.constantFrom(...OPERATORS), operand), {
        maxLength: 4,
      }),
    )
    .map(([first, rest]) => [
      ...first,
      ...rest.flatMap(([operator, tokens]) => [op(operator), ...tokens]),
    ]);

/** Any expression an author could write, as tokens: no bars inside bars. */
const expression: fc.Arbitrary<MathToken[]> = fc.letrec<{
  expression: MathToken[];
  operand: MathToken[];
  withoutBars: MathToken[];
  operandWithoutBars: MathToken[];
}>((tie) => ({
  expression: joined(tie("operand")),
  operand: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    number,
    tie("expression").map((inner) => [open, ...inner, close]),
    tie("withoutBars").map((inner) => [barOpen, ...inner, barClose]),
  ),
  withoutBars: joined(tie("operandWithoutBars")),
  operandWithoutBars: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    number,
    tie("withoutBars").map((inner) => [open, ...inner, close]),
  ),
})).expression;

describe("mathToSource", () => {
  it("writes what parseMath reads back to the same tokens", () => {
    fc.assert(
      fc.property(expression, (tokens) => {
        expect(tokensOf(mathToSource(tokens))).toEqual(tokens);
      }),
    );
  });

  it("writes the way authors do", () => {
    expect(mathToSource(tokensOf("4+-7=-3"))).toBe("4 + -7 = -3");
    expect(mathToSource(tokensOf("( 2+3 )×4"))).toBe("(2 + 3) × 4");
    expect(mathToSource(tokensOf("| -3 |+2"))).toBe("|-3| + 2");
  });
});
