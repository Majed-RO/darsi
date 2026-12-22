import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  ANSWER_KINDS,
  COMPARE_SIGNS,
  decodeAnswer,
  DIDNT_KNOW,
  encodeAnswer,
  isAnswerOf,
  readTypedNumber,
} from "./answer";
import { toArabicIndicDigits } from "./digits";

const value = (input: string) => {
  const read = readTypedNumber(input);
  return read.ok ? read.value : read.reason;
};

describe("readTypedNumber", () => {
  it.each([
    ["7", 7],
    ["٧", 7],
    ["۷", 7],
    ["١٢", 12],
    ["۱۲", 12],
    ["0", 0],
    ["007", 7],
  ])("reads %s in any digit script", (input, expected) => {
    expect(value(input)).toBe(expected);
  });

  it.each([
    ["-5", "hyphen-minus"],
    ["−5", "minus sign"],
    ["–5", "en dash"],
    ["‐5", "hyphen"],
    ["‑5", "non-breaking hyphen"],
    ["－5", "full-width hyphen-minus"],
    ["﹣5", "small hyphen-minus"],
  ])("reads %s, with a %s, as -5", (input) => {
    expect(value(input)).toBe(-5);
  });

  it("reads a minus written last, as the books draw it, as negative", () => {
    expect(value("٥-")).toBe(-5);
    expect(value("12-")).toBe(-12);
  });

  it("reads a leading plus as positive", () => {
    expect(value("+5")).toBe(5);
    expect(value("＋5")).toBe(5);
  });

  it("reads -0 as 0, never JavaScript's -0", () => {
    expect(Object.is(value("-0"), 0)).toBe(true);
    expect(Object.is(value("0-"), 0)).toBe(true);
  });

  it("ignores spaces and invisible direction marks", () => {
    expect(value(" - 1 2 ")).toBe(-12);
    expect(value("‏-‎5⁩")).toBe(-5);
  });

  it.each(["", "   ", "‏"])(
    "reads %j as no answer, not a wrong one",
    (input) => {
      expect(value(input)).toBe("empty");
    },
  );

  it.each([
    "-",
    "5-5",
    "--5",
    "-5-",
    "+5-",
    "5+",
    "1.5",
    "٥,٠",
    "abc",
    "99999999999999999",
  ])("refuses %j", (input) => {
    expect(value(input)).toBe("not-a-number");
  });

  it("never changes the value of a whole number, in any digit script", () => {
    fc.assert(
      fc.property(fc.maxSafeInteger(), (n) => {
        const expected = n === 0 ? 0 : n;
        expect(value(String(n))).toBe(expected);
        expect(value(toArabicIndicDigits(String(n)))).toBe(expected);
      }),
    );
  });

  it("changes nothing when what it read is read again", () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        const read = readTypedNumber(input);
        if (read.ok) expect(value(String(read.value))).toBe(read.value);
      }),
    );
  });
});

describe("isAnswerOf", () => {
  it("knows each kind's answers", () => {
    expect(isAnswerOf("number", -3)).toBe(true);
    expect(isAnswerOf("number", 1.5)).toBe(false);
    expect(isAnswerOf("number", -0)).toBe(false);
    expect(isAnswerOf("compare", "<")).toBe(true);
    expect(isAnswerOf("compare", "≤")).toBe(false);
    expect(isAnswerOf("true-false", false)).toBe(true);
    expect(isAnswerOf("true-false", "false")).toBe(false);
    expect(isAnswerOf("choice", 0)).toBe(true);
    expect(isAnswerOf("choice", -1)).toBe(false);
  });

  it("refuses a kind it doesn't know", () => {
    expect(isAnswerOf("essay" as "number", 1)).toBe(false);
  });
});

describe("encodeAnswer and decodeAnswer", () => {
  it.each([
    ["number", -12, "-12"],
    ["number", 0, "0"],
    ["compare", ">", ">"],
    ["true-false", true, "true"],
    ["true-false", false, "false"],
    ["choice", 2, "2"],
  ] as const)(
    "writes a %s answer %j as %j and reads it back",
    (kind, answer, text) => {
      expect(encodeAnswer(kind, answer)).toBe(text);
      expect(decodeAnswer(kind, text)).toBe(answer);
    },
  );

  it("writes that a student didn't know, and never reads it as an answer", () => {
    for (const kind of ANSWER_KINDS) {
      expect(encodeAnswer(kind, DIDNT_KNOW)).toBe(DIDNT_KNOW);
      expect(decodeAnswer(kind, DIDNT_KNOW)).toBeUndefined();
    }
  });

  it("refuses to write an answer of another kind", () => {
    expect(() => encodeAnswer("number", true)).toThrow(TypeError);
    expect(() => encodeAnswer("choice", -1)).toThrow(TypeError);
  });

  it.each([
    ["number", "05"],
    ["number", "-0"],
    ["number", "+5"],
    ["number", "٥"],
    ["number", "1e3"],
    ["number", ""],
    ["compare", "≥"],
    ["true-false", "yes"],
    ["choice", "-1"],
    ["choice", "1.0"],
  ] as const)(
    "reads back only what it writes: not a %s answer %j",
    (kind, text) => {
      expect(decodeAnswer(kind, text)).toBeUndefined();
    },
  );

  it("reads back every answer it writes", () => {
    const answers = fc.oneof(
      fc.maxSafeInteger().map((n) => ["number", n === 0 ? 0 : n] as const),
      fc.constantFrom(...COMPARE_SIGNS).map((s) => ["compare", s] as const),
      fc.boolean().map((b) => ["true-false", b] as const),
      fc.nat().map((i) => ["choice", i] as const),
    );
    fc.assert(
      fc.property(answers, ([kind, answer]) => {
        expect(decodeAnswer(kind, encodeAnswer(kind, answer))).toBe(answer);
      }),
    );
  });

  it("covers every kind", () => {
    expect(ANSWER_KINDS).toEqual(["number", "compare", "true-false", "choice"]);
  });
});
