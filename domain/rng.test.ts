import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { createRandom, isSeed, MAX_SEED } from "./rng";

const seed = fc.integer({ min: 0, max: MAX_SEED });

const draws = (s: number, count: number, min = 0, max = MAX_SEED) => {
  const random = createRandom(s);
  return Array.from({ length: count }, () => random.int(min, max));
};

describe("createRandom", () => {
  // Stored answers are re-checked from their seeds, so these numbers must
  // never change. Seed 0's first value is mulberry32's published one
  // (0.26642920868471265 × 2³²). If this test fails, the generator changed:
  // undo the change rather than update the numbers.
  it.each([
    [0, [1144304738, 1416247, 958946056, 627933444, 2007157716]],
    [1, [2693262067, 11749833, 2265367787, 4213581821, 4159151403]],
    [42, [2581720956, 1925393290, 3661312704, 2876485805, 750819978]],
    [MAX_SEED, [3850105811, 813802916, 3073704848, 4054706436, 3630262831]],
  ])("gives seed %i's pinned sequence", (s, expected) => {
    expect(draws(s, 5)).toEqual(expected);
  });

  it("gives a pinned sequence in a small range", () => {
    expect(draws(2026, 10, 1, 6)).toEqual([3, 2, 4, 4, 1, 2, 5, 5, 2, 1]);
  });

  it("gives the same sequence for the same seed", () => {
    fc.assert(
      fc.property(seed, (s) => {
        expect(draws(s, 20)).toEqual(draws(s, 20));
      }),
    );
  });

  it("gives different sequences for different seeds", () => {
    fc.assert(
      fc.property(seed, seed, (a, b) => {
        fc.pre(a !== b);
        expect(draws(a, 4)).not.toEqual(draws(b, 4));
      }),
    );
  });

  it("keeps every value in its range, both ends included", () => {
    fc.assert(
      fc.property(
        seed,
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: 0, max: 50 }),
        (s, min, width) => {
          for (const value of draws(s, 30, min, min + width)) {
            expect(Number.isInteger(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(min);
            expect(value).toBeLessThanOrEqual(min + width);
          }
        },
      ),
    );
  });

  it("reaches both ends of a small range", () => {
    const seen = new Set(draws(7, 200, 1, 3));
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it("gives the only value of a range of one", () => {
    expect(draws(9, 3, 5, 5)).toEqual([5, 5, 5]);
  });

  it("picks each item of a list", () => {
    const random = createRandom(11);
    const picked = new Set(
      Array.from({ length: 100 }, () => random.pick(["a", "b", "c"])),
    );
    expect([...picked].sort()).toEqual(["a", "b", "c"]);
  });

  it.each([[-1], [MAX_SEED + 1], [1.5], [Number.NaN]])(
    "refuses %d as a seed",
    (s) => {
      expect(isSeed(s)).toBe(false);
      expect(() => createRandom(s)).toThrow(RangeError);
    },
  );

  it.each([
    ["an empty range", 3, 2],
    ["a fraction", 0, 1.5],
    ["a range wider than 2³²", 0, 2 ** 32],
  ])("refuses %s", (_, min, max) => {
    expect(() => createRandom(1).int(min, max)).toThrow(RangeError);
  });

  it("refuses to pick from an empty list", () => {
    expect(() => createRandom(1).pick([])).toThrow(RangeError);
  });
});
