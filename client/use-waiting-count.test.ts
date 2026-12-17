import "fake-indexeddb/auto";

import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addAnswer,
  openStore,
  setCurrentStudent,
  type AttemptRecord,
  type Store,
} from "./store";
import { watchWaitingCount } from "./use-waiting-count";

// Synthetic students.
const AHMAD = "student-ahmad";
const SARA = "student-sara";

function answer(studentId: string, n: number): AttemptRecord {
  return {
    id: `${studentId}-answer-${n}`,
    studentId,
    answeredAt: new Date(Date.UTC(2026, 11, 4, 10, n)).toISOString(),
  };
}

let store: Store;
let stop: (() => void) | undefined;

/** Watches the count on the test's store; returns what was shown so far. */
function watch() {
  const show = vi.fn<(count: number | undefined) => void>();
  stop = watchWaitingCount(show, () => Promise.resolve(store));
  return show;
}

beforeEach(async () => {
  // A new, empty IndexedDB for every test, with Ahmad signed in and two of
  // his answers waiting.
  globalThis.indexedDB = new IDBFactory();
  store = await openStore();
  // Both stored on the phone, as their sign-ins do: answers are saved only
  // for a stored student.
  for (const id of [AHMAD, SARA]) {
    await store.put("students", {
      id,
      signInCode: id === AHMAD ? "48291735" : "17350482",
      displayName: id === AHMAD ? "أحمد" : "سارة",
      className: "7A",
      pinLockHash: `lock-hash-of-${id}`,
      signedInAt: new Date(Date.UTC(2026, 11, 7, 10)).toISOString(),
    });
  }
  await addAnswer(store, answer(AHMAD, 1));
  await addAnswer(store, answer(AHMAD, 2));
  await setCurrentStudent(store, AHMAD);
});

afterEach(() => {
  stop?.();
  stop = undefined;
  store.close();
});

describe("watchWaitingCount", () => {
  it("shows the current student's count, and follows new answers without blinking", async () => {
    const show = watch();
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(2));

    await addAnswer(store, answer(AHMAD, 3));
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(3));

    // Never cleared in between.
    expect(show.mock.calls).toEqual([[2], [3]]);
  });

  it("clears the previous student's count at once when another signs in", async () => {
    await addAnswer(store, answer(SARA, 1));
    const show = watch();
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(2));
    show.mockClear();

    await setCurrentStudent(store, SARA);
    // Cleared before Sara's count has been read.
    expect(show.mock.calls).toEqual([[undefined]]);

    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(1));
  });

  it("shows unknown once the student signs out", async () => {
    const show = watch();
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(2));

    await setCurrentStudent(store, undefined);
    await vi.waitFor(() => expect(show.mock.calls).toHaveLength(3));

    expect(show.mock.calls).toEqual([[2], [undefined], [undefined]]);
  });

  it("shows nothing after it is stopped", async () => {
    const show = watch();
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(2));
    stop?.();

    await addAnswer(store, answer(AHMAD, 3));
    await setCurrentStudent(store, SARA);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(show.mock.calls).toEqual([[2]]);
  });
});
