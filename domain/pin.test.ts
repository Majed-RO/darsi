import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { toArabicIndicDigits } from "./digits";
import {
  afterWrongPin,
  checkNewPin,
  isEasyPin,
  isPin,
  LOCKOUT_MINUTES,
  lockedUntil,
  MAX_WRONG_PINS,
  minutesUntil,
  newTemporaryPin,
  NO_LOCKOUT,
  parsePin,
  PIN_LENGTH,
  type PinLockout,
} from "./pin";

const MINUTE = 60_000;
const NOW = new Date("2026-12-07T10:00:00Z");

function minutesAfter(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MINUTE);
}

/** Every PIN, "0000" to "9999". */
const ALL_PINS = Array.from({ length: 10_000 }, (_, i) =>
  String(i).padStart(4, "0"),
);

describe("newTemporaryPin", () => {
  it("is exactly 4 Western digits", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 9_999 }), (value) => {
        const pin = newTemporaryPin(() => value);
        expect(pin).toHaveLength(PIN_LENGTH);
        expect(isPin(pin)).toBe(true);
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

describe("parsePin", () => {
  it("reads a PIN in any digit script, with spaces", () => {
    expect(parsePin("1234")).toBe("1234");
    expect(parsePin("١٢٣٤")).toBe("1234");
    expect(parsePin("۱۲۳۴")).toBe("1234");
    expect(parsePin(" 1 2‏3 4 ")).toBe("1234");
  });

  it("gives back every PIN typed in Arabic-Indic digits", () => {
    fc.assert(
      fc.property(fc.constantFrom(...ALL_PINS), (pin) => {
        expect(parsePin(toArabicIndicDigits(pin))).toBe(pin);
      }),
    );
  });

  it.each(["", "123", "12345", "12a4", "-123", "12.4"])(
    "refuses %j",
    (typed) => {
      expect(parsePin(typed)).toBeUndefined();
    },
  );
});

describe("isEasyPin", () => {
  it("finds exactly the 24 easy PINs", () => {
    const easy = ALL_PINS.filter(isEasyPin);
    expect(easy).toHaveLength(24);
    expect(easy).toEqual(
      expect.arrayContaining([
        "0000",
        "5555",
        "9999",
        "0123",
        "1234",
        "6789",
        "9876",
        "3210",
      ]),
    );
  });

  it.each(["1235", "0987", "8901", "1212", "1122", "2580", "0124"])(
    "lets %s through",
    (pin) => {
      expect(isEasyPin(pin)).toBe(false);
    },
  );
});

describe("checkNewPin", () => {
  it("accepts a PIN that is neither easy nor the temporary one", () => {
    expect(checkNewPin("٢٥٨٠", "4821")).toEqual({ ok: true, pin: "2580" });
  });

  it("refuses something that isn't a PIN", () => {
    expect(checkNewPin("258", "4821")).toEqual({
      ok: false,
      error: "not-a-pin",
    });
  });

  it("refuses an easy PIN", () => {
    expect(checkNewPin("1234", "4821")).toEqual({ ok: false, error: "easy" });
  });

  it("refuses the temporary PIN, whatever its digit script", () => {
    expect(checkNewPin("٤٨٢١", "4821")).toEqual({
      ok: false,
      error: "same-as-temporary",
    });
  });
});

describe("lockedUntil", () => {
  const until = minutesAfter(NOW, LOCKOUT_MINUTES);
  const locked: PinLockout = { failedPinAttempts: 0, lockedUntil: until };

  it("is nothing without a lockout", () => {
    expect(lockedUntil(NO_LOCKOUT, NOW)).toBeUndefined();
  });

  it("is the lockout's end while it lasts", () => {
    expect(lockedUntil(locked, NOW)).toEqual(until);
    expect(lockedUntil(locked, new Date(until.getTime() - 1))).toEqual(until);
  });

  it("ends at exactly the lockout's time", () => {
    expect(lockedUntil(locked, until)).toBeUndefined();
  });
});

describe("afterWrongPin", () => {
  /** The state after `count` wrong PINs in a row, from no lockout. */
  function wrongPins(count: number): PinLockout {
    let state = NO_LOCKOUT;
    for (let i = 0; i < count; i++) state = afterWrongPin(state, NOW).state;
    return state;
  }

  it("counts the first wrong PINs without telling the tries left", () => {
    for (const before of [0, 1]) {
      expect(afterWrongPin(wrongPins(before), NOW)).toEqual({
        locked: false,
        state: { failedPinAttempts: before + 1, lockedUntil: null },
        triesLeft: undefined,
      });
    }
  });

  it("tells the tries left from the 3rd wrong PIN on", () => {
    expect(afterWrongPin(wrongPins(2), NOW)).toMatchObject({ triesLeft: 2 });
    expect(afterWrongPin(wrongPins(3), NOW)).toMatchObject({ triesLeft: 1 });
  });

  it("locks the student out for 15 minutes at the 5th wrong PIN", () => {
    const result = afterWrongPin(wrongPins(MAX_WRONG_PINS - 1), NOW);
    const until = minutesAfter(NOW, LOCKOUT_MINUTES);
    expect(result).toEqual({
      locked: true,
      // The count starts again, so the lockout's end gives 5 new tries.
      state: { failedPinAttempts: 0, lockedUntil: until },
      until,
    });
  });

  it("gives 5 new tries after a lockout ends", () => {
    const afterLockout = minutesAfter(NOW, LOCKOUT_MINUTES);
    let state = wrongPins(MAX_WRONG_PINS);
    expect(lockedUntil(state, afterLockout)).toBeUndefined();
    for (let i = 1; i < MAX_WRONG_PINS; i++) {
      const result = afterWrongPin(state, afterLockout);
      expect(result.locked).toBe(false);
      state = result.state;
    }
    expect(afterWrongPin(state, afterLockout).locked).toBe(true);
  });
});

describe("minutesUntil", () => {
  it("rounds up, so the last seconds still read 1 minute", () => {
    expect(minutesUntil(minutesAfter(NOW, 15), NOW)).toBe(15);
    expect(minutesUntil(new Date(NOW.getTime() + 61_000), NOW)).toBe(2);
    expect(minutesUntil(new Date(NOW.getTime() + 1_000), NOW)).toBe(1);
  });

  it("is never below zero", () => {
    expect(minutesUntil(NOW, NOW)).toBe(0);
    expect(minutesUntil(NOW, minutesAfter(NOW, 1))).toBe(0);
  });
});
