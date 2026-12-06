// Random values for the pure rules. `domain/` never makes randomness itself
// (ADR 002): the caller passes a source, a cryptographic one on the server and
// a fixed one in tests.

/**
 * A source of random whole numbers: returns one from 0 up to, but not
 * including, `max`. On the server, `crypto.randomInt` fits as it is.
 */
export type RandomInt = (max: number) => number;

/**
 * A string of `length` random Western digits, each equally likely. Leading
 * zeros are kept, so every string of that length can come out.
 *
 * @throws {RangeError} if `random` returns something outside its range: that's
 * a broken source, and a code made from it can't be trusted.
 */
export function randomDigits(length: number, random: RandomInt): string {
  const max = 10 ** length;
  const value = random(max);
  if (!Number.isSafeInteger(value) || value < 0 || value >= max) {
    throw new RangeError(`Not a random number below ${max}: ${value}`);
  }
  return String(value).padStart(length, "0");
}
