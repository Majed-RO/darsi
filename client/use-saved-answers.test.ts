import "fake-indexeddb/auto";

import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Attempt } from "@/domain/attempt";

import {
  addAnswer,
  openStore,
  rememberSignIn,
  type Store,
  type StoredStudent,
} from "./store";
import {
  attemptsIn,
  watchSavedAnswers,
  type WhichAnswers,
} from "./use-saved-answers";

// Synthetic students and answers.
const AHMAD = "student-ahmad";
const SARA = "student-sara";

function student(id: string): StoredStudent {
  return {
    id,
    signInCode: id === AHMAD ? "48291735" : "17350482",
    displayName: id === AHMAD ? "أحمد" : "سارة",
    className: "7A",
    pinLockHash: `lock-hash-of-${id}`,
    signedInAt: "2026-12-22T10:00:00.000Z",
  };
}

let made = 0;
function attempt(change: Partial<Attempt> = {}): Attempt {
  const n = String(++made).padStart(12, "0");
  return {
    id: `00000000-0000-4000-8000-${n}`,
    studentId: AHMAD,
    kind: "diagnostic",
    curriculum: "palestine",
    subject: "math",
    grade: 7,
    unit: "order-of-operations",
    skill: "without-brackets",
    contentVersion: "0123456789abcdef",
    templateId: "add-then-multiply",
    templateVersion: 1,
    level: 1,
    seed: 1,
    numbers: { a: 2, b: 3, c: 4 },
    itemKey: `00000000-0000-4000-9000-${n}`,
    tryNumber: 1,
    hintsBefore: 0,
    answer: "14",
    correct: true,
    misconceptionId: null,
    ambiguousMisconceptionIds: [],
    answeredAt: "2026-12-22T10:01:00.000Z",
    ...change,
  };
}

let store: Store;
let stop: (() => void) | undefined;

function watch(which: WhichAnswers) {
  const show = vi.fn<(attempts: Attempt[]) => void>();
  stop = watchSavedAnswers(AHMAD, which, show, () => Promise.resolve(store));
  return show;
}

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  store = await openStore();
  await rememberSignIn(store, student(SARA));
  await rememberSignIn(store, student(AHMAD));
});

afterEach(() => {
  stop?.();
  stop = undefined;
  store.close();
});

describe("watchSavedAnswers", () => {
  it("shows the student's answers, then each new one", async () => {
    const first = attempt();
    await addAnswer(store, first);
    const show = watch("diagnostic");
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith([first]));

    const second = attempt({ answeredAt: "2026-12-22T10:02:00.000Z" });
    await addAnswer(store, second);
    await vi.waitFor(() =>
      expect(show).toHaveBeenLastCalledWith([first, second]),
    );
  });

  it("gives practice only when all are asked for, and never another student's", async () => {
    const practice = attempt({ kind: "practice" });
    await addAnswer(store, practice);
    await addAnswer(store, attempt({ studentId: SARA }));
    const diagnostic = watch("diagnostic");
    await vi.waitFor(() => expect(diagnostic).toHaveBeenCalledWith([]));
    stop?.();

    const all = watch("all");
    await vi.waitFor(() => expect(all).toHaveBeenCalledWith([practice]));
  });

  it("shows none when the store can't be read", async () => {
    const show = vi.fn<(attempts: Attempt[]) => void>();
    stop = watchSavedAnswers(AHMAD, "all", show, () =>
      Promise.reject(new Error("no")),
    );
    await vi.waitFor(() => expect(show).toHaveBeenCalledWith([]));
  });
});

describe("attemptsIn", () => {
  it("leaves out a record that isn't an attempt", () => {
    const whole = attempt();
    const { id, studentId, answeredAt } = whole;
    expect(attemptsIn([{ id, studentId, answeredAt }, whole])).toEqual([whole]);
  });
});
