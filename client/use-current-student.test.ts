import "fake-indexeddb/auto";

import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addAnswer,
  openStore,
  rememberSignIn,
  setCurrentStudent,
  type Store,
  type StoredStudent,
} from "./store";
import {
  type CurrentStudent,
  UNREADABLE,
  watchCurrentStudent,
} from "./use-current-student";

// Synthetic students.
function student(id: string, displayName: string): StoredStudent {
  return {
    id,
    signInCode: id === "student-ahmad" ? "48291735" : "17350482",
    displayName,
    className: "7A",
    pinLockHash: `lock-hash-of-${id}`,
    signedInAt: "2026-12-07T10:00:00.000Z",
  };
}
const AHMAD = student("student-ahmad", "أحمد");
const SARA = student("student-sara", "سارة");

let store: Store;
let stop: (() => void) | undefined;

function watch() {
  const show = vi.fn<(student: CurrentStudent) => void>();
  stop = watchCurrentStudent(show, () => Promise.resolve(store));
  return show;
}

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  store = await openStore();
});

afterEach(() => {
  stop?.();
  stop = undefined;
  store.close();
});

describe("watchCurrentStudent", () => {
  it("shows nobody on a new phone", async () => {
    const show = watch();

    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(null));
  });

  it("shows the student who signs in, then the next one, then nobody", async () => {
    const show = watch();
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(null));

    await rememberSignIn(store, AHMAD);
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(AHMAD));

    await rememberSignIn(store, SARA);
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(SARA));

    await setCurrentStudent(store, undefined);
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(null));
  });

  it("doesn't read the student again for a new answer", async () => {
    await rememberSignIn(store, AHMAD);
    const show = watch();
    await vi.waitFor(() => expect(show).toHaveBeenCalledTimes(1));

    await addAnswer(store, {
      id: "answer-1",
      studentId: AHMAD.id,
      answeredAt: "2026-12-07T10:01:00.000Z",
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(show).toHaveBeenCalledTimes(1);
  });

  it("says so when the store can't be read, apart from still reading", async () => {
    const show = vi.fn<(student: CurrentStudent) => void>();
    stop = watchCurrentStudent(show, () => Promise.reject(new Error("no")));

    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(UNREADABLE));
    expect(show).not.toHaveBeenCalledWith(undefined);
  });
});
