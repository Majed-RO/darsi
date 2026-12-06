import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { newTemporaryPin, PIN_LENGTH } from "./pin";

describe("newTemporaryPin", () => {
  it("is exactly 4 Western digits", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 9_999 }), (value) => {
        const pin = newTemporaryPin(() => value);
        expect(pin).toHaveLength(PIN_LENGTH);
        expect(pin).toMatch(/^[0-9]{4}$/);
      }),
    );
  });

  it("can start with zeros", () => {
    expect(newTemporaryPin(() => 7)).toBe("0007");
  });

  it("asks the source for one of 10,000 PINs", () => {
    let asked: number | undefined;
    newTemporaryPin((max) => {
      asked = max;
      return 0;
    });
    expect(asked).toBe(10_000);
  });
});
