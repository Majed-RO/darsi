import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { randomDigits } from "./random";

describe("randomDigits", () => {
  it("asks the source for a number below 10 to the power of the length", () => {
    const asked: number[] = [];
    randomDigits(8, (max) => {
      asked.push(max);
      return 0;
    });
    expect(asked).toEqual([100_000_000]);
  });

  it("keeps leading zeros", () => {
    expect(randomDigits(8, () => 0)).toBe("00000000");
    expect(randomDigits(4, () => 42)).toBe("0042");
  });

  it("reaches the largest value", () => {
    expect(randomDigits(4, (max) => max - 1)).toBe("9999");
  });

  it("gives exactly `length` Western digits for every value in range", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }),
        fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }),
        (length, fraction) => {
          const digits = randomDigits(length, (max) =>
            Math.floor(fraction * max),
          );
          expect(digits).toMatch(new RegExp(`^[0-9]{${length}}$`));
        },
      ),
    );
  });

  it.each([-1, 10_000, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "refuses %d from a broken source",
    (value) => {
      expect(() => randomDigits(4, () => value)).toThrow(RangeError);
    },
  );
});
