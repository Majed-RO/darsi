import "fake-indexeddb/auto";

import { IDBFactory } from "fake-indexeddb";
import { openDB } from "idb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addAnswer,
  countSynced,
  countWaiting,
  currentStudent,
  currentStudentId,
  markSynced,
  newestReceivedAt,
  onStoreChange,
  openStore,
  rememberSignIn,
  removeStudents,
  savePulled,
  setCurrentStudent,
  StoreBlockedError,
  storedStudents,
  StudentNotStoredError,
  studentAnswers,
  waitingAnswers,
  type AttemptRecord,
  type Store,
  type StoredStudent,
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

/** The student as remembered after signing in `n` minutes after a fixed time. */
function stored(studentId: string, n: number): StoredStudent {
  return {
    id: studentId,
    signInCode: studentId === AHMAD ? "48291735" : "17350482",
    displayName: studentId === AHMAD ? "أحمد" : "سارة",
    className: "7A",
    subjects: [MATH_7],
    pinLockHash: `lock-hash-of-${studentId}`,
    signedInAt: new Date(Date.UTC(2026, 11, 7, 10, n)).toISOString(),
  };
}

const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };

let store: Store;

beforeEach(async () => {
  // A new, empty IndexedDB for every test.
  globalThis.indexedDB = new IDBFactory();
  store = await openStore();
});

afterEach(() => {
  store.close();
});

/**
 * Stores both students' records, as their sign-ins do, without making either
 * one the current student: answers are saved only for a stored student.
 */
async function storeStudents(): Promise<void> {
  await store.put("students", stored(AHMAD, 0));
  await store.put("students", stored(SARA, 1));
}

describe("a student's queue", () => {
  beforeEach(storeStudents);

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

  it("refuses an answer of a student the phone doesn't have, saving nothing", async () => {
    await removeStudents(store, [AHMAD]);
    const listener = vi.fn();
    const stop = onStoreChange(listener);

    await expect(addAnswer(store, answer(AHMAD, 1))).rejects.toBeInstanceOf(
      StudentNotStoredError,
    );
    stop();

    expect(await studentAnswers(store, AHMAD)).toEqual([]);
    expect(listener).not.toHaveBeenCalled();
    // Another student's answers are still saved.
    await addAnswer(store, answer(SARA, 2));
    expect(await countWaiting(store, SARA)).toBe(1);
  });
});

describe("students on one phone", () => {
  beforeEach(storeStudents);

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

describe("studentAnswers", () => {
  beforeEach(storeStudents);

  it("gives a student's answers, waiting and synced, oldest first", async () => {
    await addAnswer(store, answer(AHMAD, 3));
    await addAnswer(store, answer(AHMAD, 1));
    await addAnswer(store, answer(AHMAD, 2));
    await markSynced(store, AHMAD, [answer(AHMAD, 1).id]);

    expect(await studentAnswers(store, AHMAD)).toEqual([
      answer(AHMAD, 1),
      answer(AHMAD, 2),
      answer(AHMAD, 3),
    ]);
  });

  it("never gives another student's answers", async () => {
    await addAnswer(store, answer(AHMAD, 1));
    await addAnswer(store, answer(SARA, 2));
    await markSynced(store, SARA, [answer(SARA, 2).id]);

    expect(await studentAnswers(store, AHMAD)).toEqual([answer(AHMAD, 1)]);
    expect(await studentAnswers(store, SARA)).toEqual([answer(SARA, 2)]);
  });
});

describe("markSynced", () => {
  beforeEach(storeStudents);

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

describe("answers brought back from the server", () => {
  /** A time the server received an answer, `minute` minutes after a fixed time. */
  const at = (minute: number) =>
    new Date(Date.UTC(2026, 11, 17, 9, minute)).toISOString();

  it("are saved once each, as on the server", async () => {
    await rememberSignIn(store, stored(AHMAD, 0));
    const pulled = [
      { attempt: answer(AHMAD, 1), receivedAt: at(1) },
      { attempt: answer(AHMAD, 2), receivedAt: at(2) },
    ];

    await savePulled(store, AHMAD, pulled);
    await savePulled(store, AHMAD, pulled);

    expect(await studentAnswers(store, AHMAD)).toEqual([
      answer(AHMAD, 1),
      answer(AHMAD, 2),
    ]);
    expect(await countSynced(store, AHMAD)).toBe(2);
    expect(await countWaiting(store, AHMAD)).toBe(0);
  });

  it("take an answer still waiting out of the queue, which keeps this phone's record of it", async () => {
    await rememberSignIn(store, stored(AHMAD, 0));
    const mine = { ...answer(AHMAD, 1), given: "on this phone" };
    await addAnswer(store, mine);

    await savePulled(store, AHMAD, [
      { attempt: answer(AHMAD, 1), receivedAt: at(1) },
    ]);

    expect(await waitingAnswers(store, AHMAD)).toEqual([]);
    expect(await studentAnswers(store, AHMAD)).toEqual([mine]);
  });

  it("are never saved for another student", async () => {
    await rememberSignIn(store, stored(AHMAD, 0));
    await rememberSignIn(store, stored(SARA, 1));

    await savePulled(store, AHMAD, [
      { attempt: answer(SARA, 1), receivedAt: at(1) },
    ]);

    expect(await studentAnswers(store, AHMAD)).toEqual([]);
    expect(await studentAnswers(store, SARA)).toEqual([]);
  });

  it("are never saved for a student the phone no longer has", async () => {
    await rememberSignIn(store, stored(AHMAD, 0));
    await removeStudents(store, [AHMAD]);

    await savePulled(store, AHMAD, [
      { attempt: answer(AHMAD, 1), receivedAt: at(1) },
    ]);

    expect(await studentAnswers(store, AHMAD)).toEqual([]);
  });

  it("move the student's newest received time forward, never back", async () => {
    await rememberSignIn(store, stored(AHMAD, 0));
    expect(await newestReceivedAt(store, AHMAD)).toBeUndefined();

    await savePulled(store, AHMAD, [
      { attempt: answer(AHMAD, 1), receivedAt: at(5) },
      { attempt: answer(AHMAD, 2), receivedAt: at(3) },
    ]);
    expect(await newestReceivedAt(store, AHMAD)).toBe(at(5));

    await savePulled(store, AHMAD, [
      { attempt: answer(AHMAD, 3), receivedAt: at(4) },
    ]);
    expect(await newestReceivedAt(store, AHMAD)).toBe(at(5));
  });

  it("leave the newest received time as it was when the student signs in again", async () => {
    await rememberSignIn(store, stored(AHMAD, 0));
    await savePulled(store, AHMAD, [
      { attempt: answer(AHMAD, 1), receivedAt: at(5) },
    ]);

    await rememberSignIn(store, stored(AHMAD, 1));

    expect(await newestReceivedAt(store, AHMAD)).toBe(at(5));
  });
});

describe("removeStudents", () => {
  it("removes everything of the given students, waiting answers too, and nobody else's", async () => {
    await rememberSignIn(store, stored(AHMAD, 0));
    await rememberSignIn(store, stored(SARA, 1));
    await addAnswer(store, answer(AHMAD, 1));
    await addAnswer(store, answer(AHMAD, 2));
    await markSynced(store, AHMAD, [answer(AHMAD, 1).id]);
    await addAnswer(store, answer(SARA, 3));

    expect(await removeStudents(store, [AHMAD])).toEqual({
      removedCurrent: false,
    });

    expect(await studentAnswers(store, AHMAD)).toEqual([]);
    expect((await storedStudents(store)).map(({ id }) => id)).toEqual([SARA]);
    expect(await studentAnswers(store, SARA)).toEqual([answer(SARA, 3)]);
    expect(await currentStudentId(store)).toBe(SARA);
  });

  it("signs out the current student when they're removed, and says so", async () => {
    await rememberSignIn(store, stored(AHMAD, 0));
    const listener = vi.fn();
    const stop = onStoreChange(listener);

    expect(await removeStudents(store, [AHMAD, SARA])).toEqual({
      removedCurrent: true,
    });
    stop();

    expect(await currentStudentId(store)).toBeUndefined();
    expect(await storedStudents(store)).toEqual([]);
    expect(listener.mock.calls).toEqual([
      ["answers"],
      ["students"],
      ["student"],
    ]);
  });

  it("changes nothing for no students", async () => {
    await rememberSignIn(store, stored(AHMAD, 0));
    const listener = vi.fn();
    const stop = onStoreChange(listener);

    expect(await removeStudents(store, [])).toEqual({ removedCurrent: false });
    stop();

    expect(await currentStudentId(store)).toBe(AHMAD);
    expect(listener).not.toHaveBeenCalled();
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
  beforeEach(storeStudents);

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

describe("students on the phone's list", () => {
  it("is nobody on a new phone", async () => {
    expect(await storedStudents(store)).toEqual([]);
    expect(await currentStudent(store)).toBeUndefined();
  });

  it("are remembered at sign-in, the latest first, and the latest is current", async () => {
    await rememberSignIn(store, stored(AHMAD, 1));
    await rememberSignIn(store, stored(SARA, 2));

    expect(await storedStudents(store)).toEqual([
      stored(SARA, 2),
      stored(AHMAD, 1),
    ]);
    expect(await currentStudentId(store)).toBe(SARA);
    expect(await currentStudent(store)).toEqual(stored(SARA, 2));
  });

  it("keep their class's subjects as of their latest sign-in", async () => {
    const science = { ...MATH_7, subject: "science" };
    await rememberSignIn(store, stored(AHMAD, 1));
    await rememberSignIn(store, {
      ...stored(AHMAD, 2),
      subjects: [MATH_7, science],
    });

    expect((await currentStudent(store))?.subjects).toEqual([MATH_7, science]);
  });

  it("are remembered once each, as of their latest sign-in", async () => {
    await rememberSignIn(store, stored(AHMAD, 1));
    await rememberSignIn(store, stored(SARA, 2));
    await rememberSignIn(store, stored(AHMAD, 3));

    expect(await storedStudents(store)).toEqual([
      stored(AHMAD, 3),
      stored(SARA, 2),
    ]);
  });

  it("stay on the list after signing out", async () => {
    await rememberSignIn(store, stored(AHMAD, 1));
    await setCurrentStudent(store, undefined);

    expect(await storedStudents(store)).toEqual([stored(AHMAD, 1)]);
    expect(await currentStudent(store)).toBeUndefined();
  });

  it("announces the new list and the new current student", async () => {
    const listener = vi.fn();
    const stop = onStoreChange(listener);

    await rememberSignIn(store, stored(AHMAD, 1));

    expect(listener.mock.calls).toEqual([["students"], ["student"]]);
    stop();
  });
});

describe("a phone that had version 1 of the store", () => {
  it("keeps its answers and current student, and gets an empty list", async () => {
    store.close();
    globalThis.indexedDB = new IDBFactory();
    const v1 = await openDB("darsi", 1, {
      upgrade(db) {
        const attempts = db.createObjectStore("attempts", { keyPath: "id" });
        attempts.createIndex("by-student-status", ["studentId", "status"]);
        db.createObjectStore("device");
      },
    });
    const first = answer(AHMAD, 1);
    await v1.add("attempts", {
      id: first.id,
      studentId: AHMAD,
      status: "waiting",
      attempt: first,
    });
    await v1.put("device", AHMAD, "currentStudentId");
    v1.close();

    store = await openStore();

    expect(await waitingAnswers(store, AHMAD)).toEqual([first]);
    expect(await currentStudentId(store)).toBe(AHMAD);
    expect(await storedStudents(store)).toEqual([]);
  });

  it("isn't waited for while a page of that version keeps it open", async () => {
    store.close();
    globalThis.indexedDB = new IDBFactory();
    // Like the pages before version 2: no handler lets go of the store.
    const v1 = await openDB("darsi", 1, {
      upgrade(db) {
        db.createObjectStore("attempts", { keyPath: "id" });
        db.createObjectStore("device");
      },
    });

    await expect(openStore()).rejects.toThrow(StoreBlockedError);

    // Once that page closes, the upgrade happens and the store opens.
    v1.close();
    store = await openStore();
    expect(store.version).toBe(2);
  });
});

describe("a newer version of the store, in another page", () => {
  it("gets the store: this page lets go of it", async () => {
    const newer = await openDB("darsi", store.version + 1);

    expect(newer.version).toBe(store.version + 1);
    newer.close();
    await expect(currentStudentId(store)).rejects.toThrow();
  });
});

describe("changes in another tab", () => {
  // Another tab of Darsi, as a channel of the same name.
  let otherTab: BroadcastChannel;

  beforeEach(() => {
    otherTab = new BroadcastChannel("darsi-store");
  });

  afterEach(() => {
    // An open channel would keep Vitest running.
    otherTab.close();
  });

  it("reach this page's listeners", async () => {
    const listener = vi.fn();
    const stop = onStoreChange(listener);

    otherTab.postMessage("student");

    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith("student"));
    stop();
  });

  it("are ignored when they aren't a change of the store", async () => {
    const listener = vi.fn();
    const stop = onStoreChange(listener);

    otherTab.postMessage("something else");
    otherTab.postMessage("answers");

    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith("answers"));
    expect(listener.mock.calls).toEqual([["answers"]]);
    stop();
  });

  it("are sent from this page, even with nobody listening here", async () => {
    const heard: unknown[] = [];
    otherTab.onmessage = (event) => heard.push(event.data);

    await setCurrentStudent(store, AHMAD);

    await vi.waitFor(() => expect(heard).toEqual(["student"]));
  });

  it("stop reaching this page once it stops listening", async () => {
    const listener = vi.fn();
    onStoreChange(listener)();
    const control = vi.fn();
    const stop = onStoreChange(control);

    stop();
    const later = vi.fn();
    const stopLater = onStoreChange(later);
    otherTab.postMessage("answers");

    await vi.waitFor(() => expect(later).toHaveBeenCalledWith("answers"));
    expect(listener).not.toHaveBeenCalled();
    expect(control).not.toHaveBeenCalled();
    stopLater();
  });
});
