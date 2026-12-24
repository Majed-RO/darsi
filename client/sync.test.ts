import "fake-indexeddb/auto";

import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Attempt } from "@/domain/attempt";
import {
  MAX_SYNC_BATCH,
  PULL_OVERLAP_MS,
  PULL_PAGE_SIZE,
  type PulledAttempt,
  type PullPosition,
  SYNC_VERSION,
  type SyncResponse,
} from "@/domain/sync";

import { canReachServer, noteConnectionLost, RECHECK_MS } from "./connection";
import {
  addAnswer,
  countWaiting,
  currentStudent,
  newestReceivedAt,
  openStore,
  rememberSignIn,
  type Store,
  studentAnswers,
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

/** What the phone sends. */
interface Sent {
  version: number;
  attempts: Attempt[];
  after: PullPosition | null;
}

/**
 * The server's usual answer to `sent`: it stores `stored` (by default all
 * the answers sent), each received a millisecond after the last, then sends
 * the page of the student's answers after `sent.after`, with `changes` on top.
 */
type Respond = (
  stored?: Attempt[],
  changes?: Partial<SyncResponse>,
) => Response;

/**
 * A server holding the student's answers in `held`, as received: it stores
 * what it's sent and answers with a page of them, unless a test says
 * otherwise.
 */
function server(
  reply: (sent: Sent, respond: Respond) => Response | Promise<Response> = (
    _sent,
    respond,
  ) => respond(),
) {
  const held: PulledAttempt[] = [];
  const requests: Sent[] = [];
  /** The answers sent, a batch a request. */
  const batches: Attempt[][] = [];
  let clock = Date.UTC(2026, 11, 17, 9);

  const receive = (attempt: Attempt) => {
    if (held.some((h) => h.attempt.id === attempt.id)) return;
    held.push({ attempt, receivedAt: new Date(clock++).toISOString() });
  };

  const send = vi.fn(async (url: unknown, init?: RequestInit) => {
    expect(url).toBe(SYNC_URL);
    const sent = JSON.parse(String(init?.body)) as Sent;
    expect(sent.version).toBe(SYNC_VERSION);
    requests.push(sent);
    batches.push(sent.attempts);
    const respond: Respond = (stored = sent.attempts, changes = {}) => {
      stored.forEach(receive);
      const rest = held
        .filter(({ receivedAt, attempt }) => isAfter(receivedAt, attempt.id))
        .sort(byPosition);
      function isAfter(receivedAt: string, id: string) {
        const { after } = sent;
        if (after === null || receivedAt > after.receivedAt) return true;
        return receivedAt === after.receivedAt && id > after.id;
      }
      const page = rest.slice(0, PULL_PAGE_SIZE);
      const last = page.at(-1);
      return Response.json({
        version: SYNC_VERSION,
        studentId: STUDENT,
        stored: stored.map((a) => a.id),
        subjects: [MATH_7],
        pulled: page,
        next: last
          ? { receivedAt: last.receivedAt, id: last.attempt.id }
          : sent.after,
        more: rest.length > PULL_PAGE_SIZE,
        count: held.length,
        ...changes,
      } satisfies SyncResponse);
    };
    return reply(sent, respond);
  });

  return {
    send: send as unknown as typeof fetch,
    requests,
    batches,
    held,
    /** Stores an answer given on another phone. */
    receive,
  };
}

/** The server's order: by when it received them, then by ID. */
function byPosition(a: PulledAttempt, b: PulledAttempt): number {
  if (a.receivedAt !== b.receivedAt)
    return a.receivedAt < b.receivedAt ? -1 : 1;
  return a.attempt.id < b.attempt.id ? -1 : 1;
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
  vi.useRealTimers();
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
    const { send, batches } = server((_sent, respond) =>
      respond(undefined, { subjects: [MATH_7, SCIENCE_7] }),
    );

    expect(await syncAnswers(store, STUDENT, send)).toBe("done");

    expect(batches).toEqual([[]]);
    expect((await currentStudent(store))?.subjects).toEqual([
      MATH_7,
      SCIENCE_7,
    ]);
  });

  it("notices an ended session when no answer waits too, so a reset PIN stops opening Darsi", async () => {
    const { send } = server(() => new Response(null, { status: 401 }));
    expect(await syncAnswers(store, STUDENT, send)).toBe("signed-out");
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
    const { send } = server(({ attempts }, respond) =>
      ++calls === 1
        ? // All but the batch's first answer.
          respond(attempts.slice(1))
        : new Response(null, { status: 500 }),
    );

    expect(await syncAnswers(store, STUDENT, send)).toBe("failed");

    expect(await countWaiting(store, STUDENT)).toBe(21);
  });

  it("sends the answers saved while it sends, on its next pass", async () => {
    const [first, second] = await waiting(2);
    const later = answer(9);
    const sync = server(async (_sent, respond) => {
      if (sync.requests.length === 1) await addAnswer(store, later);
      return respond();
    });

    expect(await syncAnswers(store, STUDENT, sync.send)).toBe("done");

    expect(sync.batches).toEqual([[first, second], [later]]);
    expect(await countWaiting(store, STUDENT)).toBe(0);
  });

  it("stops when the server stores none of a batch, rather than sending it again", async () => {
    await waiting(2);
    const { send } = server((_sent, respond) => respond([]));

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
    const { send } = server((_sent, respond) =>
      respond(undefined, { subjects: [MATH_7, SCIENCE_7] }),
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

describe("syncAnswers bringing back the student's answers", () => {
  it("saves the answers given on another phone, each once", async () => {
    const sync = server();
    const elsewhere = [answer(100), answer(101), answer(102)];
    elsewhere.forEach((a) => sync.receive(a));

    expect(await syncAnswers(store, STUDENT, sync.send)).toBe("done");
    expect(await syncAnswers(store, STUDENT, sync.send)).toBe("done");

    expect(await studentAnswers(store, STUDENT)).toEqual(elsewhere);
    expect(await countWaiting(store, STUDENT)).toBe(0);
  });

  it("reads them page by page, each page after the last", async () => {
    const sync = server();
    const count = 2 * PULL_PAGE_SIZE + 30;
    for (let n = 0; n < count; n++) sync.receive(answer(n));
    const endOfPage = (page: number) => {
      const last = sync.held[page * PULL_PAGE_SIZE - 1]!;
      return { receivedAt: last.receivedAt, id: last.attempt.id };
    };

    expect(await syncAnswers(store, STUDENT, sync.send)).toBe("done");

    expect(sync.requests.map(({ after }) => after)).toEqual([
      null,
      endOfPage(1),
      endOfPage(2),
    ]);
    expect(await studentAnswers(store, STUDENT)).toHaveLength(count);
  });

  it("starts a few minutes before the newest answer it has from the server", async () => {
    const sync = server();
    await waiting(1);
    await syncAnswers(store, STUDENT, sync.send);
    const newest = sync.held.at(-1)!.receivedAt;
    expect(await newestReceivedAt(store, STUDENT)).toBe(newest);

    expect(await syncAnswers(store, STUDENT, sync.send)).toBe("done");

    expect(sync.requests.map(({ after }) => after)).toEqual([
      null,
      {
        receivedAt: new Date(
          Date.parse(newest) - PULL_OVERLAP_MS,
        ).toISOString(),
        id: "",
      },
    ]);
  });

  it("reads them all once more when it has fewer than the server counts", async () => {
    const sync = server();
    sync.receive(answer(1));
    await syncAnswers(store, STUDENT, sync.send);
    // An answer from another phone that the server shows only now, though it
    // was received before the minutes the next sync reads again.
    const late = answer(2);
    sync.held.unshift({
      attempt: late,
      receivedAt: new Date(
        Date.parse(sync.held[0]!.receivedAt) - 60 * 60 * 1000,
      ).toISOString(),
    });

    expect(await syncAnswers(store, STUDENT, sync.send)).toBe("done");

    expect(sync.requests).toHaveLength(3);
    expect(sync.requests[1]!.after).not.toBeNull();
    expect(sync.requests[2]!.after).toBeNull();
    expect((await studentAnswers(store, STUDENT)).map(({ id }) => id)).toEqual([
      answer(1).id,
      late.id,
    ]);
  });

  it("reads them all once more only once a sync, whatever the count", async () => {
    const sync = server((_sent, respond) => respond(undefined, { count: 99 }));
    sync.receive(answer(1));

    expect(await syncAnswers(store, STUDENT, sync.send)).toBe("done");

    expect(sync.requests.map(({ after }) => after)).toEqual([null, null]);
  });

  it("stops when the server says there's more but its page ended where it started", async () => {
    const { send } = server((sent, respond) =>
      respond(undefined, { pulled: [], next: sent.after, more: true }),
    );

    expect(await syncAnswers(store, STUDENT, send)).toBe("failed");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("moves past a page of answers the server couldn't send back", async () => {
    // The first page's answers fail a rule added after they were stored, so
    // the server leaves them out, but says where the page ended.
    const sync = server((sent, respond) =>
      respond(undefined, sent.after === null ? { pulled: [] } : {}),
    );
    const count = PULL_PAGE_SIZE + 30;
    for (let n = 0; n < count; n++) sync.receive(answer(n));
    const last = sync.held[PULL_PAGE_SIZE - 1]!;
    const endOfPage = { receivedAt: last.receivedAt, id: last.attempt.id };

    expect(await syncAnswers(store, STUDENT, sync.send)).toBe("done");

    // The count never matches, so it reads everything once more, once.
    expect(sync.requests.map(({ after }) => after)).toEqual([
      null,
      endOfPage,
      null,
      endOfPage,
    ]);
    expect(await studentAnswers(store, STUDENT)).toEqual(
      sync.held.slice(PULL_PAGE_SIZE).map(({ attempt }) => attempt),
    );
  });

  it("keeps nothing of an answer about another student", async () => {
    // Another tab signed Sara in while Ahmad's sync was running.
    await waiting(1);
    const { send } = server((_sent, respond) =>
      respond([], {
        studentId: "student-sara",
        subjects: [SCIENCE_7],
        pulled: [{ attempt: answer(5), receivedAt: "2026-12-17T09:00:00Z" }],
      }),
    );

    expect(await syncAnswers(store, STUDENT, send)).toBe("failed");

    expect(await countWaiting(store, STUDENT)).toBe(1);
    expect(await newestReceivedAt(store, STUDENT)).toBeUndefined();
    expect((await currentStudent(store))?.subjects).toEqual([MATH_7]);
  });

  it("keeps the queue when an answer it brings back can't be read", async () => {
    await waiting(1);
    const { send } = server((_sent, respond) =>
      respond(undefined, {
        pulled: [{ attempt: answer(5), receivedAt: "yesterday" }],
      }),
    );

    expect(await syncAnswers(store, STUDENT, send)).toBe("failed");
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
    vi.useFakeTimers();
    const sync = vi.fn(async (): Promise<SyncOutcome> => "done");
    const stop = keepSynced(STUDENT, { onSignedOut: vi.fn(), sync });
    // Past the pause after a sync (when-connected.test.ts).
    await vi.advanceTimersByTimeAsync(RECHECK_MS);

    // A request fails while the phone says it's online, then the regular
    // check of the server passes: no "online" event comes.
    noteConnectionLost();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(await canReachServer()).toBe(true);
    expect(sync).toHaveBeenCalledTimes(2);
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
