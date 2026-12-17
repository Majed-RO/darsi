import "fake-indexeddb/auto";

import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type CheckedStudent,
  MAX_CHECKED_STUDENTS,
  STUDENTS_CHECK_VERSION,
} from "@/domain/students-check";

import {
  addAnswer,
  countWaiting,
  currentStudentId,
  openStore,
  rememberSignIn,
  setCurrentStudent,
  type Store,
  storedStudents,
  type StoredStudent,
} from "./store";
import {
  checkStudents,
  keepStudentsChecked,
  STUDENTS_CHECK_URL,
  type StudentsCheckOutcome,
} from "./students-check";

// Synthetic students, IDs like the server's.
const AHMAD = "ahmad000000000000000000001";
const SARA = "sara0000000000000000000002";

/** A student as remembered after signing in `n` minutes after a fixed time. */
function stored(id: string, n: number, signInCode = codeOf(n)): StoredStudent {
  return {
    id,
    signInCode,
    displayName: id === AHMAD ? "أحمد" : "سارة",
    className: "7A",
    pinLockHash: `lock-hash-of-${id}`,
    signedInAt: new Date(Date.UTC(2026, 11, 7, 10, n)).toISOString(),
  };
}

/** A sign-in code for the `n`th student. */
function codeOf(n: number): string {
  return String(48291735 + n).padStart(8, "0");
}

/**
 * A server where the students in `existing` exist, unless a test says
 * otherwise: it answers with those it's asked about.
 */
function server(
  existing: string[],
  reply: (asked: CheckedStudent[]) => Response | undefined = () => undefined,
) {
  const requests: CheckedStudent[][] = [];
  const send = vi.fn(async (url: unknown, init?: RequestInit) => {
    expect(url).toBe(STUDENTS_CHECK_URL);
    const body = JSON.parse(String(init?.body)) as {
      version: number;
      students: CheckedStudent[];
    };
    expect(body.version).toBe(STUDENTS_CHECK_VERSION);
    requests.push(body.students);
    return (
      reply(body.students) ??
      Response.json({
        version: STUDENTS_CHECK_VERSION,
        existing: body.students
          .map(({ id }) => id)
          .filter((id) => existing.includes(id)),
      })
    );
  });
  return { send: send as unknown as typeof fetch, requests };
}

let store: Store;
let navigator: { onLine: boolean };

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  store = await openStore();
  // The reachability check before each request: the phone is online and
  // the server answers it.
  navigator = { onLine: true };
  vi.stubGlobal("navigator", navigator);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null)),
  );
});

afterEach(() => {
  store.close();
  vi.unstubAllGlobals();
});

describe("checkStudents", () => {
  it("removes everything of the students who no longer exist, and keeps the others", async () => {
    await rememberSignIn(store, stored(AHMAD, 1));
    await rememberSignIn(store, stored(SARA, 2));
    await addAnswer(store, {
      id: "answer-1",
      studentId: AHMAD,
      answeredAt: new Date(Date.UTC(2026, 11, 7, 11)).toISOString(),
    });
    const { send, requests } = server([SARA]);

    expect(await checkStudents(store, send)).toEqual({ removedCurrent: false });

    // Each student as their ID with their code, nothing else.
    expect(requests).toEqual([
      [
        { id: SARA, code: codeOf(2) },
        { id: AHMAD, code: codeOf(1) },
      ],
    ]);
    expect((await storedStudents(store)).map(({ id }) => id)).toEqual([SARA]);
    expect(await countWaiting(store, AHMAD)).toBe(0);
    expect(await currentStudentId(store)).toBe(SARA);
  });

  it("says when the signed-in student was removed, and signs them out", async () => {
    await rememberSignIn(store, stored(SARA, 1));
    await rememberSignIn(store, stored(AHMAD, 2));
    const { send } = server([SARA]);

    expect(await checkStudents(store, send)).toEqual({ removedCurrent: true });
    expect(await currentStudentId(store)).toBeUndefined();
  });

  it("asks about the students a group at a time", async () => {
    const count = MAX_CHECKED_STUDENTS + 5;
    const ids = Array.from({ length: count }, (_, n) => `student${n}`);
    for (const [n, id] of ids.entries()) {
      await rememberSignIn(store, stored(id, n));
    }
    const { send, requests } = server(ids);

    expect(await checkStudents(store, send)).toEqual({ removedCurrent: false });

    expect(requests.map((group) => group.length)).toEqual([
      MAX_CHECKED_STUDENTS,
      5,
    ]);
    expect(await storedStudents(store)).toHaveLength(count);
  });

  it("sends nothing when no student is stored", async () => {
    const { send } = server([]);
    expect(await checkStudents(store, send)).toEqual({ removedCurrent: false });
    expect(send).not.toHaveBeenCalled();
  });

  it("leaves alone a record the server would refuse", async () => {
    await rememberSignIn(store, stored(AHMAD, 1, "not a code"));
    await rememberSignIn(store, stored(SARA, 2));
    const { send, requests } = server([]);

    await checkStudents(store, send);

    expect(requests).toEqual([[{ id: SARA, code: codeOf(2) }]]);
    expect((await storedStudents(store)).map(({ id }) => id)).toEqual([AHMAD]);
  });

  it("removes nothing offline, or when the server doesn't answer as the check", async () => {
    await rememberSignIn(store, stored(AHMAD, 1));
    const gone = server([]);

    navigator.onLine = false;
    expect(await checkStudents(store, gone.send)).toBe("offline");
    expect(gone.send).not.toHaveBeenCalled();

    navigator.onLine = true;
    const dropped = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await checkStudents(store, dropped as unknown as typeof fetch)).toBe(
      "offline",
    );

    const failing = server([], () => new Response(null, { status: 500 }));
    expect(await checkStudents(store, failing.send)).toBe("failed");

    const strange = server([], () => Response.json({ existing: "nobody" }));
    expect(await checkStudents(store, strange.send)).toBe("failed");

    expect(await storedStudents(store)).toHaveLength(1);
    expect(await currentStudentId(store)).toBe(AHMAD);
  });

  it("keeps a group the server doesn't answer, after removing from the groups it did", async () => {
    const ids = Array.from(
      { length: MAX_CHECKED_STUDENTS + 1 },
      (_, n) => `student${n}`,
    );
    for (const [n, id] of ids.entries()) {
      await rememberSignIn(store, stored(id, n));
    }
    let calls = 0;
    const { send } = server([], () =>
      ++calls === 2 ? new Response(null, { status: 500 }) : undefined,
    );

    // The signed-in student, the latest, was in the first group.
    expect(await checkStudents(store, send)).toEqual({ removedCurrent: true });

    // The latest first: the first group was removed, the last one stays.
    expect((await storedStudents(store)).map(({ id }) => id)).toEqual([
      "student0",
    ]);

    await setCurrentStudent(store, "student0");
    calls = 1;
    expect(await checkStudents(store, send)).toBe("failed");
    expect(await currentStudentId(store)).toBe("student0");
  });
});

describe("keepStudentsChecked", () => {
  let window: EventTarget;
  beforeEach(() => {
    window = new EventTarget();
    vi.stubGlobal("window", window);
  });

  /** Lets the check's run end. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("checks at once and when the phone comes back online", async () => {
    const check = vi.fn(async (): Promise<StudentsCheckOutcome> => ({
      removedCurrent: false,
    }));
    const stop = keepStudentsChecked({ check });
    await settle();
    expect(check).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event("online"));
    await settle();
    expect(check).toHaveBeenCalledTimes(2);
    stop();
  });

  it("says when the signed-in student was removed", async () => {
    const onCurrentRemoved = vi.fn();
    const check = vi.fn(async (): Promise<StudentsCheckOutcome> => ({
      removedCurrent: true,
    }));
    const stop = keepStudentsChecked({ onCurrentRemoved, check });
    await settle();
    expect(onCurrentRemoved).toHaveBeenCalledTimes(1);
    stop();
  });

  it("says nothing for a check that ends after it stopped", async () => {
    const onCurrentRemoved = vi.fn();
    let end: (outcome: StudentsCheckOutcome) => void = () => {};
    const check = vi.fn(
      () =>
        new Promise<StudentsCheckOutcome>((resolve) => {
          end = resolve;
        }),
    );
    const stop = keepStudentsChecked({ onCurrentRemoved, check });
    stop();
    end({ removedCurrent: true });
    await settle();

    window.dispatchEvent(new Event("online"));
    await settle();
    expect(onCurrentRemoved).not.toHaveBeenCalled();
    expect(check).toHaveBeenCalledTimes(1);
  });
});
