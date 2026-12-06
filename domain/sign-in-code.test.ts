import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { toArabicIndicDigits } from "./digits";
import {
  formatSignInCode,
  isSignInCode,
  newSignInCode,
  parseSignInCode,
  SIGN_IN_CODE_LENGTH,
} from "./sign-in-code";

const PERSIAN_ZERO = 0x06f0;

function toPersianDigits(text: string): string {
  return text.replace(/[0-9]/g, (digit) =>
    String.fromCharCode(PERSIAN_ZERO + Number(digit)),
  );
}

/** Any stored code: 8 Western digits. */
const storedCode = fc.stringMatching(/^[0-9]{8}$/);

/** A stored code in one of the three digit scripts. */
const codeInAnyScript = fc
  .tuple(
    storedCode,
    fc.constantFrom(
      (code: string) => code,
      toArabicIndicDigits,
      toPersianDigits,
    ),
  )
  .map(([code, script]) => ({ code, typed: script(code) }));

describe("newSignInCode", () => {
  it("is exactly 8 Western digits", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 99_999_999 }), (value) => {
        const code = newSignInCode(() => value);
        expect(code).toHaveLength(SIGN_IN_CODE_LENGTH);
        expect(isSignInCode(code)).toBe(true);
      }),
    );
  });

  it("can start with zeros", () => {
    expect(newSignInCode(() => 1735)).toBe("00001735");
  });
});

describe("isSignInCode", () => {
  it.each(["48291735", "00000000", "99999999"])("accepts %s", (code) => {
    expect(isSignInCode(code)).toBe(true);
  });

  it.each(["", "4829173", "482917350", "4829 1735", "٤٨٢٩١٧٣٥", "4829173a"])(
    "refuses %j",
    (value) => {
      expect(isSignInCode(value)).toBe(false);
    },
  );
});

describe("formatSignInCode", () => {
  it("shows two groups of four", () => {
    expect(formatSignInCode("48291735")).toBe("4829 1735");
    expect(formatSignInCode("00001735")).toBe("0000 1735");
  });

  it.each(["", "4829 1735", "1234567", "٤٨٢٩١٧٣٥"])(
    "refuses %j, which isn't a stored code",
    (value) => {
      expect(() => formatSignInCode(value)).toThrow(RangeError);
    },
  );
});

describe("parseSignInCode", () => {
  it.each([
    ["48291735", "Western digits"],
    ["4829 1735", "the displayed form"],
    ["٤٨٢٩ ١٧٣٥", "Arabic-Indic digits"],
    ["۴۸۲۹۱۷۳۵", "Persian digits"],
    ["  48 29 17 35  ", "spaces anywhere"],
    ["4829 1735", "a no-break space"],
    ["⁦4829 1735⁩", "direction marks from a copied text"],
    ["‎48291735‏", "left-to-right and right-to-left marks"],
    ["٤٨٢9 17۳۵", "mixed scripts"],
  ])("reads %j (%s)", (typed) => {
    expect(parseSignInCode(typed)).toBe("48291735");
  });

  it.each([
    ["", "nothing"],
    ["4829173", "7 digits"],
    ["482917350", "9 digits"],
    ["4829-1735", "a hyphen"],
    ["-48291735", "a minus sign"],
    ["4829l735", "a letter"],
    ["رمز", "Arabic letters"],
  ])("refuses %j (%s)", (typed) => {
    expect(parseSignInCode(typed)).toBeUndefined();
  });

  it("reads back every displayed code", () => {
    fc.assert(
      fc.property(storedCode, (code) => {
        expect(parseSignInCode(formatSignInCode(code))).toBe(code);
      }),
    );
  });

  it("reads a code in any digit script, with spaces anywhere", () => {
    fc.assert(
      fc.property(
        codeInAnyScript,
        fc.array(fc.constantFrom(" ", " ", "‏"), {
          minLength: SIGN_IN_CODE_LENGTH + 1,
          maxLength: SIGN_IN_CODE_LENGTH + 1,
        }),
        ({ code, typed }, gaps) => {
          // One separator (maybe several characters long) before each digit
          // and after the last.
          const spaced = [...typed].map((digit, i) => gaps[i] + digit);
          const text = spaced.join("") + gaps[SIGN_IN_CODE_LENGTH];
          expect(parseSignInCode(text)).toBe(code);
        },
      ),
    );
  });
});
