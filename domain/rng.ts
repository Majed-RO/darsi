// The seeded random generator behind every practice question (ADR 007).
//
// A question is made from a template and a seed, and the seed is stored with
// the student's answer, so the server can make the same question again and
// check the answer itself. That only works if a seed always gives the same
// numbers, on every phone and on the server, today and in a year: the
// algorithm below must never change, and its test pins its output. A better
// generator would need a new seed format, not a change here.
//
// The algorithm is mulberry32: 32 bits of state, whole-number arithmetic only
// (`Math.imul` and shifts), so every JavaScript engine gives the same results.

/** The largest seed: seeds are whole numbers from 0 to 2³² − 1. */
export const MAX_SEED = 0xffff_ffff;

/** What a template's generator may use to choose its numbers. */
export type Random = {
  /** A whole number from `min` to `max`, both included, each equally likely. */
  int(min: number, max: number): number;
  /** One of `items`, each equally likely. */
  pick<T>(items: readonly T[]): T;
};

/** Whether `seed` is a seed: a whole number from 0 to `MAX_SEED`. */
export function isSeed(seed: unknown): seed is number {
  return (
    Number.isInteger(seed) &&
    (seed as number) >= 0 &&
    (seed as number) <= MAX_SEED
  );
}

/** @throws {RangeError} if `seed` isn't a seed (see `isSeed`). */
export function createRandom(seed: number): Random {
  if (!isSeed(seed)) throw new RangeError(`Not a seed: ${seed}`);
  let state = seed;

  /** The next number from 0 up to, but not including, 2³². */
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };

  const int = (min: number, max: number): number => {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
      throw new RangeError(`Not whole numbers: ${min} to ${max}`);
    }
    if (min > max) throw new RangeError(`An empty range: ${min} to ${max}`);
    const size = max - min + 1;
    if (size > 2 ** 32)
      throw new RangeError(`Too wide a range: ${min} to ${max}`);
    // Scaling 32 random bits to the range favours some values by at most one
    // part in 2³² / size: invisible for the small ranges questions use.
    return min + Math.floor((next() / 2 ** 32) * size);
  };

  return {
    int,
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) throw new RangeError("Nothing to pick from");
      return items[int(0, items.length - 1)] as T;
    },
  };
}
