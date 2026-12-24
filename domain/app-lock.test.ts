import { describe, expect, it } from "vitest";

import { isUnlocked, lockedOutUntil } from "./app-lock";
import { afterWrongPin, NO_LOCKOUT, type PinLockout } from "./pin";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.UTC(2026, 11, 24, 10, 0);

describe("isUnlocked", () => {
  const usedAgo = (ms: number) => ({ studentId: "sara", lastUsedAt: NOW - ms });

  it("is locked until the PIN is typed", () => {
    expect(isUnlocked(undefined, "sara", NOW)).toBe(false);
  });

  it("stays open until 10 minutes without use, and locks at exactly 10", () => {
    expect(isUnlocked(usedAgo(0), "sara", NOW)).toBe(true);
    expect(isUnlocked(usedAgo(10 * MINUTE - 1), "sara", NOW)).toBe(true);
    expect(isUnlocked(usedAgo(10 * MINUTE), "sara", NOW)).toBe(false);
    expect(isUnlocked(usedAgo(DAY), "sara", NOW)).toBe(false);
  });

  it("isn't opened for one student by another's PIN", () => {
    expect(isUnlocked(usedAgo(0), "huda", NOW)).toBe(false);
  });

  it("locks when the clock was moved back, but not for a small correction", () => {
    expect(isUnlocked(usedAgo(-5 * SECOND), "sara", NOW)).toBe(true);
    expect(isUnlocked(usedAgo(-2 * MINUTE), "sara", NOW)).toBe(false);
  });
});

describe("lockedOutUntil", () => {
  /** The state after five wrong PINs at `NOW`. */
  function afterFive(): PinLockout {
    let state = NO_LOCKOUT;
    for (let i = 0; i < 5; i++) {
      state = afterWrongPin(state, new Date(NOW)).state;
    }
    return state;
  }

  it("has nothing to wait for before the 5th wrong PIN", () => {
    const four = { failedPinAttempts: 4, lockedUntil: null };
    expect(lockedOutUntil(NO_LOCKOUT, new Date(NOW))).toBeUndefined();
    expect(lockedOutUntil(four, new Date(NOW))).toBeUndefined();
  });

  it("lasts 15 minutes", () => {
    const end = new Date(NOW + 15 * MINUTE);
    expect(lockedOutUntil(afterFive(), new Date(NOW))).toEqual(end);
    expect(lockedOutUntil(afterFive(), new Date(end.getTime() - 1))).toEqual(
      end,
    );
    expect(lockedOutUntil(afterFive(), end)).toBeUndefined();
  });

  it("holds through a small clock correction, never for days", () => {
    expect(
      lockedOutUntil(afterFive(), new Date(NOW - 5 * SECOND)),
    ).toBeDefined();
    expect(lockedOutUntil(afterFive(), new Date(NOW - DAY))).toBeUndefined();
  });
});
