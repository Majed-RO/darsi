import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { readTypedNumber } from "./answer";
import {
  deleteLast,
  NOTHING_TYPED,
  toggleMinus,
  typeDigit,
  type TypedNumber,
  typedText,
  typedValue,
} from "./typed-number";

/** The keys pressed, in order: digits, "-" for minus, "⌫" for delete. */
function press(keys: string): TypedNumber {
  let typed = NOTHING_TYPED;
  for (const key of keys) {
    if (key === "-") typed = toggleMinus(typed);
    else if (key === "⌫") typed = deleteLast(typed);
    else typed = typeDigit(typed, key);
  }
  return typed;
}

describe("the answer keypad", () => {
  it("starts with nothing typed, which is no answer", () => {
    expect(typedValue(NOTHING_TYPED)).toBeUndefined();
    expect(typedText(NOTHING_TYPED)).toBe("");
  });

  it("adds digits in order", () => {
    expect(typedValue(press("120"))).toBe(120);
    expect(typedText(press("120"))).toBe("١٢٠");
  });

  it("makes the number negative with the minus key, before or after the digits", () => {
    expect(typedValue(press("-53"))).toBe(-53);
    expect(typedValue(press("5-3"))).toBe(-53);
    expect(typedValue(press("53-"))).toBe(-53);
    expect(typedText(press("53-"))).toBe("-٥٣");
  });

  it("turns the sign back with a second press", () => {
    expect(typedValue(press("5--"))).toBe(5);
  });

  it("shows a minus typed before any digit, or on zero, but reads it as 0", () => {
    expect(typedText(press("-"))).toBe("-");
    expect(typedValue(press("-"))).toBeUndefined();
    expect(typedText(press("-0"))).toBe("-٠");
    expect(typedValue(press("-0"))).toBe(0);
    expect(Object.is(typedValue(press("-0")), -0)).toBe(false);
  });

  it("replaces a leading zero", () => {
    expect(press("07").digits).toBe("7");
    expect(press("00").digits).toBe("0");
  });

  it("takes any number an answer can be, and stops past the largest", () => {
    const largest = String(Number.MAX_SAFE_INTEGER); // 9007199254740991
    expect(typedValue(press("1000000"))).toBe(1_000_000);
    expect(typedValue(press(`-${largest}`))).toBe(-Number.MAX_SAFE_INTEGER);
    expect(press(`${largest}0`).digits).toBe(largest);
    expect(press("9007199254740992").digits).toBe("900719925474099");
  });

  it("deletes the last digit, then the sign", () => {
    expect(typedValue(press("-53⌫"))).toBe(-5);
    expect(press("-5⌫")).toEqual({ digits: "", negative: true });
    expect(press("-5⌫⌫")).toEqual(NOTHING_TYPED);
    expect(press("⌫")).toEqual(NOTHING_TYPED);
  });

  it("refuses a key that isn't a digit", () => {
    expect(() => typeDigit(NOTHING_TYPED, "٥")).toThrow(RangeError);
  });

  it("reads back as the number it shows, for any keys", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(..."0123456789-⌫")), (keys) => {
        const typed = press(keys.join(""));
        const read = readTypedNumber(typedText(typed));
        const value = typedValue(typed);
        if (value === undefined) expect(read.ok).toBe(false);
        else expect(read).toEqual({ ok: true, value });
      }),
    );
  });
});
