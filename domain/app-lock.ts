// The app lock (ADR 021): the phone asks for the student's PIN when Darsi is
// opened, and again after a while without use, so whoever picks up a shared
// phone doesn't find the last student's practice open. Wrong PINs lock it
// out by the rules of the sign-in (domain/pin.ts).
//
// The times come from the phone's clock, which anyone can change. A clock
// moved back must never keep a student out for days, nor keep Darsi open, so
// both rules below also look at times that can't be right.

import { LOCKOUT_MINUTES, lockedUntil, type PinLockout } from "./pin";

const MINUTE_MS = 60_000;

/** How long Darsi stays open without use before it asks for the PIN again. */
export const LOCK_AFTER_MS = 10 * MINUTE_MS;

/** Phones correct their clocks by a few seconds: that isn't a change. */
const CLOCK_SLACK_MS = MINUTE_MS;

/**
 * Which sign-in's PIN opened Darsi, and when it was last used, in
 * milliseconds. The sign-in, not only the student: after a PIN reset, what
 * the old PIN opened isn't open for the new one.
 */
export type Unlock = { signIn: string; lastUsedAt: number };

/**
 * Whether Darsi is still open for this sign-in at `now`: its own PIN opened
 * it, and it was used less than 10 minutes ago. A last use in the future
 * means the clock was moved back, so it's locked.
 */
export function isUnlocked(
  unlock: Unlock | undefined,
  signIn: string,
  now: number,
): boolean {
  if (unlock === undefined || unlock.signIn !== signIn) return false;
  const unused = now - unlock.lastUsedAt;
  return unused >= -CLOCK_SLACK_MS && unused < LOCK_AFTER_MS;
}

/**
 * When the phone's lockout ends, or `undefined` if there's none at `now`. One
 * that ends later than any lockout lasts was started before the clock was
 * moved back, so it's over.
 */
export function lockedOutUntil(state: PinLockout, now: Date): Date | undefined {
  const until = lockedUntil(state, now);
  if (until === undefined) return undefined;
  const left = until.getTime() - now.getTime();
  return left <= LOCKOUT_MINUTES * MINUTE_MS + CLOCK_SLACK_MS
    ? until
    : undefined;
}
