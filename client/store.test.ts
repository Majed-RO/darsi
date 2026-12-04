import "fake-indexeddb/auto";

import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addAnswer,
  countWaiting,
  currentStudentId,
  markSynced,
  onStoreChange,
  openStore,
  setCurrentStudent,
  waitingAnswers,
  type AttemptRecord,
  type Store,
} from "./store";

// Synthetic students.
const AHMAD = "student-ahmad";
const SARA = "student-sara";

/** The student's `n`th answer, given `n` minutes after a fixed time. */
function answer(studentId: string, n: number): AttemptRecord {
  return {
    id: `${studentId}-answer-${n}`,
    studentId,
    answeredAt: new Date(Date.UTC(2026, 11, 4, 10, n)).toISOString(),
  };
}

let store: Store;

beforeEach(async () => {
  // A new, empty IndexedDB for every test.
  globalThis.indexedDB = new IDBFactory();
  store = await openStore();
});

afterEach(() => {
  store.close();
});

describe("a student's queue", () => {
  it("holds each new answer until the server has it, oldest first", async () => {
    await addAnswer(store, answer(AHMAD, 2));
    await addAnswer(store, answer(AHMAD, 1));

    expect(await waitingAnswers(store, AHMAD)).toEqual([
      answer(AHMAD, 1),
      answer(AHMAD, 2),
    ]);
    expect(await countWaiting(store, AHMAD)).toBe(2);
  });

  it("survives closing and reopening the store", async () => {
    await addAnswer(store, answer(AHMAD, 1));
    store.close();

    store = await openStore();

    expect(await waitingAnswers(store, AHMAD)).toEqual([answer(AHMAD, 1)]);
  });

  it("keeps an answer saved twice only once", async () => {
    await addAnswer(store, answer(AHMAD, 1));
    await addAnswer(store, answer(AHMAD, 1));

    expect(await countWaiting(store, AHMAD)).toBe(1);
  });

  it("is empty for a student with no answers", async () => {
    expect(await waitingAnswers(store, SARA)).toEqual([]);
    expect(await countWaiting(store, SARA)).toBe(0);
  });
});

describe("students on one phone", () => {
  it("each have their own queue", async () => {
    await addAnswer(store, answer(AHMAD, 1));
    await addAnswer(store, answer(AHMAD, 2));
    await addAnswer(store, answer(SARA, 3));

    expect(await waitingAnswers(store, SARA)).toEqual([answer(SARA, 3)]);
    expect(await countWaiting(store, AHMAD)).toBe(2);
  });

  it("keep their queues when another student signs in", async () => {
    await setCurrentStudent(store, AHMAD);
    await addAnswer(store, answer(AHMAD, 1));

    await setCurrentStudent(store, SARA);

    expect(await currentStudentId(store)).toBe(SARA);
    expect(await countWaiting(store, SARA)).toBe(0);
    expect(await waitingAnswers(store, AHMAD)).toEqual([answer(AHMAD, 1)]);
  });
});

describe("markSynced", () => {
  it("takes only the given answers out of the queue", async () => {
    for (const n of [1, 2, 3]) await addAnswer(store, answer(AHMAD, n));

    await markSynced(store, AHMAD, [answer(AHMAD, 1).id, answer(AHMAD, 3).id]);

    expect(await waitingAnswers(store, AHMAD)).toEqual([answer(AHMAD, 2)]);
  });

  it("never touches another student's answers", async () => {
    await addAnswer(store, answer(SARA, 1));

    await markSynced(store, AHMAD, [answer(SARA, 1).id]);

    expect(await countWaiting(store, SARA)).toBe(1);
  });

  it("ignores answers the phone doesn't have", async () => {
    await addAnswer(store, answer(AHMAD, 1));

    await markSynced(store, AHMAD, ["not-on-this-phone"]);

    expect(await countWaiting(store, AHMAD)).toBe(1);
  });

  it("never lets a synced answer go back to waiting", async () => {
    await addAnswer(store, answer(AHMAD, 1));
    await markSynced(store, AHMAD, [answer(AHMAD, 1).id]);

    await addAnswer(store, answer(AHMAD, 1));

    expect(await countWaiting(store, AHMAD)).toBe(0);
  });
});

describe("the current student", () => {
  it("is nobody on a new phone", async () => {
    expect(await currentStudentId(store)).toBeUndefined();
  });

  it("is remembered after reopening the store, until signed out", async () => {
    await setCurrentStudent(store, AHMAD);
    store.close();
    store = await openStore();

    expect(await currentStudentId(store)).toBe(AHMAD);

    await setCurrentStudent(store, undefined);

    expect(await currentStudentId(store)).toBeUndefined();
  });
});

describe("onStoreChange", () => {
  it("calls the listener after each change, with what changed, until it stops listening", async () => {
    const listener = vi.fn();
    const stop = onStoreChange(listener);

    await addAnswer(store, answer(AHMAD, 1));
    await markSynced(store, AHMAD, [answer(AHMAD, 1).id]);
    await setCurrentStudent(store, AHMAD);
    await setCurrentStudent(store, undefined);
    expect(listener.mock.calls).toEqual([
      ["answers"],
      ["answers"],
      ["student"],
      ["student"],
    ]);

    stop();
    await addAnswer(store, answer(AHMAD, 2));
    expect(listener).toHaveBeenCalledTimes(4);
  });
});
