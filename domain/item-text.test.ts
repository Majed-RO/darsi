import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { Line } from "./content";
import { fillText, placeholdersOf, TextError } from "./item-text";

const num = (value: number) => ({ type: "number", value }) as const;
const op = (operator: "+" | "-" | "×" | "=") =>
  ({ type: "operator", operator }) as const;

describe("fillText", () => {
  it("fills placeholders inside math and keeps the text around it", () => {
    expect(
      fillText("ما ناتج `{a} + {b} × {c}`؟", { a: 2, b: 3, c: 4 }),
    ).toEqual<Line>([
      { type: "text", text: "ما ناتج " },
      { type: "math", tokens: [num(2), op("+"), num(3), op("×"), num(4)] },
      { type: "text", text: "؟" },
    ]);
  });

  it("fills a negative value attached to its digits, so it isn't subtraction", () => {
    expect(fillText("`{a} - {b}`", { a: 5, b: -3 })).toEqual<Line>([
      { type: "math", tokens: [num(5), op("-"), num(-3)] },
    ]);
  });

  it("fills a placeholder inside an absolute value's bars", () => {
    expect(fillText("`|{b}| = {a}`", { a: 3, b: -3 })).toEqual<Line>([
      {
        type: "math",
        tokens: [
          { type: "bar", side: "open" },
          num(-3),
          { type: "bar", side: "close" },
          op("="),
          num(3),
        ],
      },
    ]);
  });

  it("allows math without placeholders and a placeholder used twice", () => {
    expect(fillText("`{a} = {a}` و`1 + 1`", { a: 7 })).toEqual<Line>([
      { type: "math", tokens: [num(7), op("="), num(7)] },
      { type: "text", text: " و" },
      { type: "math", tokens: [num(1), op("+"), num(1)] },
    ]);
  });

  it("makes bold text, with math inside it", () => {
    expect(
      fillText("**نضرب `{b} × {c}` أولًا**.", { b: 3, c: 4 }),
    ).toEqual<Line>([
      {
        type: "strong",
        children: [
          { type: "text", text: "نضرب " },
          { type: "math", tokens: [num(3), op("×"), num(4)] },
          { type: "text", text: " أولًا" },
        ],
      },
      { type: "text", text: "." },
    ]);
  });

  it.each([
    ["a digit outside math", "اجمع 2 و`{a}`", /digit outside math/],
    [
      "an Arabic-Indic digit outside math",
      "اجمع ٢ و`{a}`",
      /digit outside math/,
    ],
    ["a placeholder outside math", "اجمع {a}", /placeholder outside math/],
    ["math never closed", "اجمع `{a}", /never closed/],
    ["bold never closed", "**اجمع `{a}`", /never closed/],
    ["empty bold", "اجمع ****`{a}`", /bold text is empty/],
    ["an empty text", "  ", /empty/],
    ["empty math", "اجمع ``", /can't be read \(empty\)/],
    ["a misspelled placeholder", "`{1a}`", /isn't a placeholder/],
    ["a number the item doesn't have", "`{z}`", /names no number/],
    ["a name every object has", "`{toString}`", /names no number/],
    [
      "a minus that's neither subtraction nor a sign",
      "`{a} -{a}`",
      /can't be read/,
    ],
    ["a minus before a negative value", "`-{b}`", /can't be read/],
  ])("refuses %s", (_, text, message) => {
    expect(() => fillText(text, { a: 1, b: -2 })).toThrow(message);
    expect(() => fillText(text, { a: 1, b: -2 })).toThrow(TextError);
  });

  it("refuses a value that isn't a whole number", () => {
    expect(() => fillText("`{a}`", { a: 1.5 })).toThrow(/isn't a whole number/);
  });

  it("fills any whole numbers into a well-formed expression", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1e6, max: 1e6 }),
        fc.integer({ min: -1e6, max: 1e6 }),
        (a, b) => {
          const [math] = fillText("`({a} + {b}) × {a} - {b}`", { a, b });
          expect(math?.type).toBe("math");
        },
      ),
    );
  });
});

describe("placeholdersOf", () => {
  it("lists the placeholders a text uses, in math and bold", () => {
    expect(placeholdersOf("نضرب `{b} × {c}` ثم **`{a} + {bc}`**")).toEqual(
      new Set(["b", "c", "a", "bc"]),
    );
  });

  it("finds none in a text without placeholders", () => {
    expect(placeholdersOf("أي العمليتين نبدأ بها؟")).toEqual(new Set());
  });

  it("refuses what fillText refuses, without numbers", () => {
    expect(() => placeholdersOf("اجمع 2")).toThrow(TextError);
    expect(() => placeholdersOf("`{a} -{b}`")).toThrow(/can't be read/);
    expect(() => placeholdersOf("`{}`")).toThrow(/isn't a placeholder/);
  });
});
