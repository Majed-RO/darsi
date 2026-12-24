import "fake-indexeddb/auto";

import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { checkLockPin, isOpenFor, markUnlocked, watchUnlock } from "./app-lock";
import { hashPinForLock } from "./pin-lock-hash";
import {
  openStore,
  rememberSignIn,
  type Store,
  storedStudent,
  type StoredStudent,
} from "./store";

const SARA = "student-sara";
const HUDA = "student-huda";
const MINUTE = 60_000;
const START = new Date("2026-12-24T10:00:00.000Z");

/** The tab's session storage: what a reload keeps and a new tab lacks. */
function newTab(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  } as Storage;
}

let page: EventTarget;
let stops: (() => void)[] = [];

function watch(studentId = SARA) {
  const onChange = vi.fn<() => void>();
  stops.push(watchUnlock(studentId, onChange));
  return onChange;
}

/** Moves the clock without running timers, as on a phone put away. */
function putAwayFor(ms: number) {
  vi.setSystemTime(Date.now() + ms);
}

beforeEach(() => {
  // Only the clock and the timers: the store needs the real event loop.
  vi.useFakeTimers({
    now: START,
    toFake: ["Date", "setTimeout", "clearTimeout"],
  });
  page = new EventTarget();
  vi.stubGlobal("window", page);
  vi.stubGlobal("document", page);
  vi.stubGlobal("sessionStorage", newTab());
});

afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("an opening", () => {
  it("starts with the student's own PIN, in this tab only", () => {
    expect(isOpenFor(SARA)).toBe(false);

    markUnlocked(SARA);
    expect(isOpenFor(SARA)).toBe(true);
    expect(isOpenFor(HUDA)).toBe(false);

    vi.stubGlobal("sessionStorage", newTab());
    expect(isOpenFor(SARA)).toBe(false);
  });

  it("locks by itself after 10 minutes without use", () => {
    markUnlocked(SARA);
    const onChange = watch();
    onChange.mockClear();

    vi.advanceTimersByTime(10 * MINUTE - 1);
    expect(isOpenFor(SARA)).toBe(true);
    expect(onChange).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(isOpenFor(SARA)).toBe(false);
    expect(onChange).toHaveBeenCalled();
  });

  it.each(["pointerdown", "keydown", "wheel"])(
    "lasts 10 minutes more after a %s",
    (use) => {
      markUnlocked(SARA);
      watch();
      vi.advanceTimersByTime(9 * MINUTE);
      page.dispatchEvent(new Event(use));

      vi.advanceTimersByTime(9 * MINUTE);
      expect(isOpenFor(SARA)).toBe(true);
      vi.advanceTimersByTime(MINUTE);
      expect(isOpenFor(SARA)).toBe(false);
    },
  );

  it.each(["visibilitychange", "pageshow"])(
    "is checked on a %s, since a phone stops a hidden page's timers",
    (event) => {
      markUnlocked(SARA);
      const onChange = watch();
      onChange.mockClear();

      putAwayFor(11 * MINUTE);
      page.dispatchEvent(new Event(event));
      expect(onChange).toHaveBeenCalled();
      expect(isOpenFor(SARA)).toBe(false);
    },
  );

  it("isn't extended by the first touch after a long pause", () => {
    markUnlocked(SARA);
    const onChange = watch();
    onChange.mockClear();

    putAwayFor(11 * MINUTE);
    page.dispatchEvent(new Event("pointerdown"));
    expect(onChange).toHaveBeenCalled();
    expect(isOpenFor(SARA)).toBe(false);
  });

  it("doesn't come back when the clock is moved back", () => {
    markUnlocked(SARA);
    watch();
    vi.advanceTimersByTime(10 * MINUTE);

    vi.setSystemTime(START);
    expect(isOpenFor(SARA)).toBe(false);
  });

  it("tells the watchers when a PIN opens Darsi", () => {
    const onChange = watch();
    onChange.mockClear();

    markUnlocked(SARA);
    expect(onChange).toHaveBeenCalled();
  });

  it("isn't followed any more once its watcher stops", () => {
    markUnlocked(SARA);
    const onChange = watch();
    for (const stop of stops) stop();
    onChange.mockClear();

    vi.advanceTimersByTime(20 * MINUTE);
    page.dispatchEvent(new Event("pointerdown"));
    markUnlocked(SARA);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("works in memory when the browser refuses session storage", () => {
    const refuse = () => {
      throw new Error("refused");
    };
    vi.stubGlobal("sessionStorage", {
      getItem: refuse,
      setItem: refuse,
      removeItem: refuse,
    });

    markUnlocked(SARA);
    expect(isOpenFor(SARA)).toBe(true);
    watch();
    vi.advanceTimersByTime(10 * MINUTE);
    expect(isOpenFor(SARA)).toBe(false);
  });

  it.each(["{", "null", '"sara"', '{"studentId":"student-sara"}'])(
    "is locked when what's stored isn't an opening: %s",
    (text) => {
      sessionStorage.setItem("darsi-unlocked", text);
      expect(isOpenFor(SARA)).toBe(false);
    },
  );
});

describe("checkLockPin", () => {
  let store: Store;

  async function student(id: string, pin: string): Promise<StoredStudent> {
    return {
      id,
      signInCode: id === SARA ? "48291735" : "17350482",
      displayName: id === SARA ? "سارة" : "هدى",
      className: "7A",
      pinLockHash: await hashPinForLock(pin),
      signedInAt: START.toISOString(),
    };
  }

  /** Types a wrong PIN this many times, and gives the last answer. */
  async function wrong(times: number, id = SARA) {
    let last;
    for (let i = 0; i < times; i++)
      last = await checkLockPin(store, id, "0000");
    return last;
  }

  beforeEach(async () => {
    globalThis.indexedDB = new IDBFactory();
    store = await openStore();
    await rememberSignIn(store, await student(HUDA, "1357"));
    await rememberSignIn(store, await student(SARA, "2580"));
  });

  afterEach(() => store.close());

  it("opens Darsi for the right PIN, and clears the wrong ones", async () => {
    await wrong(4);
    expect(isOpenFor(SARA)).toBe(false);

    expect(await checkLockPin(store, SARA, "2580")).toEqual({
      status: "right",
    });
    expect(isOpenFor(SARA)).toBe(true);
    expect((await storedStudent(store, SARA))?.pinLockout).toBeUndefined();
  });

  it("says how many tries are left from the 3rd wrong PIN on", async () => {
    expect(await wrong(2)).toMatchObject({
      status: "wrong",
      triesLeft: undefined,
    });
    expect(await wrong(1)).toMatchObject({ status: "wrong", triesLeft: 2 });
    expect(await wrong(1)).toMatchObject({ status: "wrong", triesLeft: 1 });
    expect(await wrong(1)).toMatchObject({ status: "locked" });
  });

  it("refuses even the right PIN for 15 minutes, on a new opening too", async () => {
    await wrong(5);
    store.close();
    store = await openStore();
    vi.stubGlobal("sessionStorage", newTab());

    putAwayFor(15 * MINUTE - 1);
    expect(await checkLockPin(store, SARA, "2580")).toMatchObject({
      status: "locked",
    });
    expect(isOpenFor(SARA)).toBe(false);

    putAwayFor(1);
    expect(await checkLockPin(store, SARA, "2580")).toEqual({
      status: "right",
    });
  });

  it("counts each student's wrong PINs apart", async () => {
    await wrong(5);
    expect(await checkLockPin(store, HUDA, "1357")).toEqual({
      status: "right",
    });
    expect(isOpenFor(SARA)).toBe(false);
  });

  it("starts the count again after a new sign-in", async () => {
    await wrong(5);
    await rememberSignIn(store, await student(SARA, "9753"));

    expect(await checkLockPin(store, SARA, "9753")).toEqual({
      status: "right",
    });
  });

  it("can't check a PIN against a hash it doesn't know, or for nobody", async () => {
    await rememberSignIn(store, {
      ...(await student(SARA, "2580")),
      pinLockHash: "from-another-version",
    });

    await expect(checkLockPin(store, SARA, "2580")).rejects.toThrow();
    await expect(checkLockPin(store, "gone", "2580")).rejects.toThrow();
    expect(isOpenFor(SARA)).toBe(false);
  });
});
