import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { inTurn } from "./in-turn";

describe("inTurn", () => {
  const texts = ["a", "b", "c"];

  it("gives the texts in order, from 1, starting over after the last", () => {
    expect([1, 2, 3, 4, 5].map((n) => inTurn(texts, n))).toEqual([
      "a",
      "b",
      "c",
      "a",
      "b",
    ]);
  });

  it("never gives the same text twice in a row when there are several", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 6 }),
        fc.integer({ min: -100, max: 100 }),
        (length, n) => {
          const list = Array.from({ length }, (_, i) => i);
          expect(inTurn(list, n)).not.toBe(inTurn(list, n + 1));
        },
      ),
    );
  });

  it("refuses an empty list", () => {
    expect(() => inTurn([], 1)).toThrow(RangeError);
  });
});
