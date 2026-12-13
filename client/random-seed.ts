// The phone's random numbers for practice questions (ADR 007): each question
// is made from a seed, a whole number from 0 to 2³² − 1, stored with the
// answer so the server can make the same question again.

/** A new seed from the browser's secure random numbers. */
export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}
