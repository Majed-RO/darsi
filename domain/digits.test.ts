import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  digitValue,
  formatInteger,
  toArabicIndicDigits,
  toWesternDigits,
} from "./digits";

const WESTERN = "0123456789";
const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

/**
 * Text that looks like what a phone sends: digits in all three scripts, mixed
 * with minus signs, plus signs, spaces, Arabic letters, Arabic punctuation and
 * any other UTF-16 unit, including lone surrogates.
 */
const typedText = fc.string({
  unit: fc.oneof(
    fc.constantFrom(...WESTERN, ...ARABIC_INDIC, ...PERSIAN),
    fc.constantFrom("-", "−", "+", " ", "د", "ر", "س", "٫", "٬", "،"),
    fc.string({ unit: "binary", minLength: 1, maxLength: 1 }),
  ),
});

describe("digitValue", () => {
  it.each([...WESTERN, ...ARABIC_INDIC, ...PERSIAN])(
    "reads the digit %s",
    (digit) => {
      const value = digitValue(digit);
      expect(value).toBeDefined();
      expect([WESTERN, ARABIC_INDIC, PERSIAN].map((s) => s[value!])).toContain(
        digit,
      );
    },
  );

  it.each(["", "-", "a", "د", "٫", "/", ":", "٩٩", "😀"])(
    "returns undefined for %j, which isn't one digit",
    (text) => {
      expect(digitValue(text)).toBeUndefined();
    },
  );
});

describe("toWesternDigits", () => {
  it("converts Arabic-Indic and Persian digits", () => {
    expect(toWesternDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(toWesternDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
  });

  it("keeps everything that isn't a digit", () => {
    expect(toWesternDigits("-٥ و ۱۲ + 3")).toBe("-5 و 12 + 3");
  });

  it("is idempotent", () => {
    fc.assert(
      fc.property(typedText, (text) => {
        const once = toWesternDigits(text);
        expect(toWesternDigits(once)).toBe(once);
      }),
    );
  });
});

describe("toArabicIndicDigits", () => {
  it("converts Western and Persian digits", () => {
    expect(toArabicIndicDigits("0123456789")).toBe("٠١٢٣٤٥٦٧٨٩");
    expect(toArabicIndicDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("٠١٢٣٤٥٦٧٨٩");
  });

  it("is idempotent", () => {
    fc.assert(
      fc.property(typedText, (text) => {
        const once = toArabicIndicDigits(text);
        expect(toArabicIndicDigits(once)).toBe(once);
      }),
    );
  });
});

describe.each([
  ["toWesternDigits", toWesternDigits, WESTERN],
  ["toArabicIndicDigits", toArabicIndicDigits, ARABIC_INDIC],
])("%s changes only digits", (_, convert, script) => {
  it("keeps every other unit, and each digit's value, in place", () => {
    fc.assert(
      fc.property(typedText, (text) => {
        const converted = convert(text);
        expect(converted).toHaveLength(text.length);
        for (let i = 0; i < text.length; i++) {
          const value = digitValue(text.charAt(i));
          expect(converted.charAt(i)).toBe(
            value === undefined ? text.charAt(i) : script[value],
          );
        }
      }),
    );
  });
});

describe("formatInteger", () => {
  it.each([
    [0, "٠"],
    [-0, "٠"],
    [5, "٥"],
    [-5, "-٥"],
    [10, "١٠"],
    [-1234, "-١٢٣٤"],
    [Number.MAX_SAFE_INTEGER, "٩٠٠٧١٩٩٢٥٤٧٤٠٩٩١"],
  ])("shows %d as %s", (value, text) => {
    expect(formatInteger(value)).toBe(text);
  });

  it("uses only Arabic-Indic digits, with a minus first in reading order for negatives", () => {
    fc.assert(
      fc.property(fc.maxSafeInteger(), (value) => {
        const text = formatInteger(value);
        expect(text).toMatch(/^-?[٠-٩]+$/);
        expect(text.startsWith("-")).toBe(value < 0);
      }),
    );
  });

  it("reads back as the same number once the digits are converted", () => {
    fc.assert(
      fc.property(fc.maxSafeInteger(), (value) => {
        expect(Number(toWesternDigits(formatInteger(value)))).toBe(value);
      }),
    );
  });

  it.each([1.5, -0.1, Number.NaN, Infinity, -Infinity, 2 ** 53])(
    "refuses %d, which isn't a safe integer",
    (value) => {
      expect(() => formatInteger(value)).toThrow(RangeError);
    },
  );
});
