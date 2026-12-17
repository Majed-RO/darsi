import "fake-indexeddb/auto";

import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Attempt } from "@/domain/attempt";
import { MAX_SYNC_BATCH, SYNC_VERSION } from "@/domain/sync";

import { canReachServer, noteConnectionLost } from "./connection";
import {
  addAnswer,
  countWaiting,
  currentStudent,
  openStore,
  rememberSignIn,
  type Store,
} from "./store";
import {
  keepSynced,
  requestSync,
  SYNC_URL,
  type SyncOutcome,
  syncAnswers,
} from "./sync";

const STUDENT = "student-ahmad";
const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };
const SCIENCE_7 = { curriculum: "palestine", subject: "science", grade: 7 };

/** The student's `n`th answer, given `n` seconds after a fixed time. */
function answer(n: number): Attempt {
  const uuid = (prefix: string) =>
    `${prefix}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  return {
    id: uuid("a"),
    studentId: STUDENT,
    kind: "practice",
    curriculum: "palestine",
    subject: "math",
    grade: 7,
    unit: "order-of-operations",
    contentVersion: "0123456789abcdef",
    skill: "multiply",
    templateId: "multiply-two",
    templateVersion: 1,
    level: 1,
    seed: n,
    numbers: { a: 2, b: 3 },
    itemKey: uuid("b"),
    tryNumber: 1,
    hintsBefore: 0,
    answer: "6",
    correct: true,
    misconceptionId: null,
    ambiguousMisconceptionIds: [],
    answeredAt: new Date(Date.UTC(2026, 11, 16, 10, 0, n)).toISOString(),
  };
}

/** A server that stores what it's sent, unless a test says otherwise. */
function server(
  reply: (attempts: Attempt[]) => Response | Promise<Response> = (attempts) =>
    Response.json({
      version: SYNC_VERSION,
      stored: attempts.map((a) => a.id),
      subjects: [MATH_7],
    }),
) {
  const batches: Attempt[][] = [];
  const send = vi.fn(async (url: unknown, init?: RequestInit) => {
    expect(url).toBe(SYNC_URL);
    const body = JSON.parse(String(init?.body)) as {
      version: number;
      attempts: Attempt[];
    };
    expect(body.version).toBe(SYNC_VERSION);
    batches.push(body.attempts);
    return reply(body.attempts);
  });
  return { send: send as unknown as typeof fetch, batches };
}

let store: Store;
let navigator: { onLine: boolean };

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  store = await openStore();
  await rememberSignIn(store, {
    id: STUDENT,
    signInCode: "48291735",
    displayName: "أحمد",
    className: "7A",
    subjects: [MATH_7],
    pinLockHash: "lock-hash",
    signedInAt: new Date(Date.UTC(2026, 11, 16)).toISOString(),
  });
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

async function waiting(count: number): Promise<Attempt[]> {
  const answers = Array.from({ length: count }, (_, n) => answer(n));
  for (const a of answers) await addAnswer(store, a);
  return answers;
}

describe("syncAnswers", () => {
  it("sends the waiting answers, oldest first, and takes them out of the queue", async () => {
    const answers = await waiting(3);
    const { send, batches } = server();

    expect(await syncAnswers(store, STUDENT, send)).toBe("done");

    expect(batches).toEqual([answers]);
    expect(await countWaiting(store, STUDENT)).toBe(0);
  });

  it("still asks for the student's subjects when no answer waits", async () => {
    const { send, batches } = server((attempts) =>
      Response.json({
        version: SYNC_VERSION,
        stored: attempts.map((a) => a.id),
        subjects: [MATH_7, SCIENCE_7],
      }),
    );

    expect(await syncAnswers(store, STUDENT, send)).toBe("done");

    expect(batches).toEqual([[]]);
    expect((await currentStudent(store))?.subjects).toEqual([
      MATH_7,
      SCIENCE_7,
    ]);
  });

  it("doesn't sign the student out over an ended session when no answer waits", async () => {
    const { send } = server(() => new Response(null, { status: 401 }));
    expect(await syncAnswers(store, STUDENT, send)).toBe("done");
  });

  it("sends batch after batch until none waits", async () => {
    await waiting(2 * MAX_SYNC_BATCH + 20);
    const { send, batches } = server();

    expect(await syncAnswers(store, STUDENT, send)).toBe("done");

    expect(batches.map((batch) => batch.length)).toEqual([
      MAX_SYNC_BATCH,
      MAX_SYNC_BATCH,
      20,
    ]);
    expect(await countWaiting(store, STUDENT)).toBe(0);
  });

  it("keeps every answer the server didn't store, and stops when a batch fails", async () => {
    await waiting(MAX_SYNC_BATCH + 20);
    let calls = 0;
    const { send } = server((attempts) =>
      ++calls === 1
        ? Response.json({
            version: SYNC_VERSION,
            // All but the batch's first answer.
            stored: attempts.slice(1).map((a) => a.id),
            subjects: [MATH_7],
          })
        : new Response(null, { status: 500 }),
    );

    expect(await syncAnswers(store, STUDENT, send)).toBe("failed");

    expect(await countWaiting(store, STUDENT)).toBe(21);
  });

  it("sends the answers saved while it sends, on its next pass", async () => {
    const [first, second] = await waiting(2);
    const later = answer(9);
    const { send, batches } = server(async (attempts) => {
      if (batches.length === 1) await addAnswer(store, later);
      return Response.json({
        version: SYNC_VERSION,
        stored: attempts.map((a) => a.id),
        subjects: [MATH_7],
      });
    });

    expect(await syncAnswers(store, STUDENT, send)).toBe("done");

    expect(batches).toEqual([[first, second], [later]]);
    expect(await countWaiting(store, STUDENT)).toBe(0);
  });

  it("stops when the server stores none of a batch, rather than sending it again", async () => {
    await waiting(2);
    const { send } = server(() =>
      Response.json({ version: SYNC_VERSION, stored: [], subjects: [MATH_7] }),
    );

    expect(await syncAnswers(store, STUDENT, send)).toBe("failed");
    expect(send).toHaveBeenCalledTimes(1);
    expect(await countWaiting(store, STUDENT)).toBe(2);
  });

  it("keeps the queue when the session has ended", async () => {
    await waiting(2);
    const { send } = server(() => new Response(null, { status: 401 }));

    expect(await syncAnswers(store, STUDENT, send)).toBe("signed-out");
    expect(await countWaiting(store, STUDENT)).toBe(2);
  });

  it("keeps the queue when the server's answer isn't the sync's", async () => {
    await waiting(2);
    const { send } = server(() => Response.json({ stored: "everything" }));

    expect(await syncAnswers(store, STUDENT, send)).toBe("failed");
    expect(await countWaiting(store, STUDENT)).toBe(2);
  });

  it("sends nothing offline, and keeps the queue when the connection drops", async () => {
    await waiting(2);
    const { send } = server();

    navigator.onLine = false;
    expect(await syncAnswers(store, STUDENT, send)).toBe("offline");
    expect(send).not.toHaveBeenCalled();

    navigator.onLine = true;
    const dropped = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(
      await syncAnswers(store, STUDENT, dropped as unknown as typeof fetch),
    ).toBe("offline");
    expect(await countWaiting(store, STUDENT)).toBe(2);
  });

  it("refreshes the student's subjects from the server's answer", async () => {
    await waiting(1);
    const { send } = server((attempts) =>
      Response.json({
        version: SYNC_VERSION,
        stored: attempts.map((a) => a.id),
        subjects: [MATH_7, SCIENCE_7],
      }),
    );

    await syncAnswers(store, STUDENT, send);

    expect((await currentStudent(store))?.subjects).toEqual([
      MATH_7,
      SCIENCE_7,
    ]);
  });

  it("leaves an answer saved in a form the server wouldn't take waiting, and sends the others", async () => {
    const [first] = await waiting(2);
    await addAnswer(store, {
      id: "not-an-attempt",
      studentId: STUDENT,
      answeredAt: first!.answeredAt,
    });
    const { send, batches } = server();

    expect(await syncAnswers(store, STUDENT, send)).toBe("done");

    expect(batches.flat().map((a) => a.id)).not.toContain("not-an-attempt");
    expect(await countWaiting(store, STUDENT)).toBe(1);
  });
});

describe("keepSynced", () => {
  /** A sync that ends when the test says, with the outcome it gives. */
  function controlledSync() {
    const ends: ((outcome: SyncOutcome) => void)[] = [];
    const sync = vi.fn(
      () => new Promise<SyncOutcome>((resolve) => ends.push(resolve)),
    );
    const end = async (outcome: SyncOutcome = "done") => {
      ends.shift()?.(outcome);
      // Lets the sync's loop go on.
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    return { sync, end };
  }

  let window: EventTarget;
  beforeEach(() => {
    window = new EventTarget();
    vi.stubGlobal("window", window);
  });

  it("syncs at once, when the phone comes back online, and on request", async () => {
    const { sync, end } = controlledSync();
    const stop = keepSynced(STUDENT, { onSignedOut: vi.fn(), sync });
    expect(sync).toHaveBeenCalledTimes(1);
    expect(sync).toHaveBeenCalledWith(STUDENT);
    await end();

    window.dispatchEvent(new Event("online"));
    expect(sync).toHaveBeenCalledTimes(2);
    await end();

    requestSync();
    expect(sync).toHaveBeenCalledTimes(3);
    await end();
    stop();
  });

  it("runs one sync at a time, and once more after one asked for meanwhile", async () => {
    const { sync, end } = controlledSync();
    const stop = keepSynced(STUDENT, { onSignedOut: vi.fn(), sync });

    requestSync();
    requestSync();
    window.dispatchEvent(new Event("online"));
    expect(sync).toHaveBeenCalledTimes(1);

    await end();
    expect(sync).toHaveBeenCalledTimes(2);
    await end();
    expect(sync).toHaveBeenCalledTimes(2);
    stop();
  });

  it("stops and says so when the session has ended", async () => {
    const { sync, end } = controlledSync();
    const onSignedOut = vi.fn();
    keepSynced(STUDENT, { onSignedOut, sync });

    await end("signed-out");
    expect(onSignedOut).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event("online"));
    requestSync();
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it("tries again on the next occasion after a sync fails", async () => {
    let calls = 0;
    const sync = vi.fn(async (): Promise<SyncOutcome> => {
      if (++calls === 1) throw new Error("The store couldn't be read");
      return "done";
    });
    const stop = keepSynced(STUDENT, { onSignedOut: vi.fn(), sync });
    await new Promise((resolve) => setTimeout(resolve, 0));

    requestSync();
    expect(sync).toHaveBeenCalledTimes(2);
    stop();
  });

  it("syncs when the server can be reached again, though the phone never went offline", async () => {
    const { sync, end } = controlledSync();
    const stop = keepSynced(STUDENT, { onSignedOut: vi.fn(), sync });
    await end();

    // A request fails while the phone says it's online, then the regular
    // check of the server passes: no "online" event comes.
    noteConnectionLost();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(await canReachServer()).toBe(true);
    expect(sync).toHaveBeenCalledTimes(2);
    await end();
    stop();
  });

  it("sends nothing more once stopped", async () => {
    const { sync, end } = controlledSync();
    const stop = keepSynced(STUDENT, { onSignedOut: vi.fn(), sync });
    await end();
    stop();

    window.dispatchEvent(new Event("online"));
    requestSync();
    noteConnectionLost();
    await canReachServer();
    expect(sync).toHaveBeenCalledTimes(1);
  });
});
