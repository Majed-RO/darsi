import { type Attempt, attemptSchema } from "@/domain/attempt";
import {
  firstPullPosition,
  MAX_SYNC_BATCH,
  type PullPosition,
  SYNC_VERSION,
  type SyncRequest,
  syncResponseSchema,
} from "@/domain/sync";

import {
  isConnectionLost,
  noteConnectionLost,
  whenReachable,
} from "./connection";
import {
  countSynced,
  getStore,
  markSynced,
  newestReceivedAt,
  savePulled,
  type Store,
  updateStudentSubjects,
  waitingAnswers,
} from "./store";
import { type Runner, runWhenConnected } from "./when-connected";

// The phone's side of the sync (ADR 015): sends a student's waiting answers
// to the server, a batch at a time, oldest first, until none waits. Only the
// answers the server says it has leave the queue; whatever fails stays for
// the next sync, so no answer is lost, and the server stores each one once
// however often it's sent.
//
// Each answer from the server also brings a page of the student's answers,
// in the order the server received them, which the phone saves once each:
// those given on another phone, and its own with the time the server
// received them. Each sync starts reading a few minutes before the newest
// one it has, and goes on page by page. Then it compares how many of the
// student's answers it has from the server with the server's count, and when
// they differ, reads them all once more: an answer stored by another phone
// can become visible after the minutes read again, and that still brings it.

/** The sync's address: a Route Handler, stable across deployments. */
export const SYNC_URL = "/api/sync";

export type SyncOutcome =
  /** No answer of the student's waits any more (or none did). */
  | "done"
  /** The server couldn't be reached: the answers wait. */
  | "offline"
  /** The server answered with an error: the answers wait. */
  | "failed"
  /**
   * The session has ended (a PIN reset, or a student deleted): the answers
   * wait, and the student must sign in again to send them.
   */
  | "signed-out";

/**
 * Sends a student's waiting answers, batch after batch, and saves the
 * student's answers the server sends back. Answers the phone saved in a form
 * the server wouldn't accept are left waiting rather than blocking the
 * others; the app never saves one.
 */
export async function syncAnswers(
  store: Store,
  studentId: string,
  send: typeof fetch = fetch,
): Promise<SyncOutcome> {
  const pull: Pull = {
    after: firstPullPosition(await newestReceivedAt(store, studentId)),
  };
  let page: PageEnd = { more: false, count: 0 };
  for (let sent = false; ; sent = true) {
    // The queue is read and checked once a pass, then sent a batch at a
    // time; answers saved meanwhile are read on the next pass.
    const waiting = (await waitingAnswers(store, studentId)).flatMap(
      (record): Attempt[] => {
        const parsed = attemptSchema.safeParse(record);
        return parsed.success ? [parsed.data] : [];
      },
    );
    if (waiting.length === 0 && sent) break;
    // With no answer waiting, one request still goes: its answer brings the
    // student's subjects and answers, and a student whose class has none yet
    // has nothing to answer.
    const batches =
      waiting.length === 0 ? [[]] : inBatches(waiting, MAX_SYNC_BATCH);
    for (const batch of batches) {
      const answer = await exchange(store, studentId, batch, pull, send);
      if (typeof answer === "string") return answer;
      page = answer;
    }
    if (waiting.length === 0) break;
  }

  // The rest of the student's answers, page by page; then the count check,
  // which reads them all once more, at most once a sync.
  for (let fromStart = false; ;) {
    while (page.more) {
      const answer = await exchange(store, studentId, [], pull, send);
      if (typeof answer === "string") return answer;
      page = answer;
    }
    if (fromStart || page.count === (await countSynced(store, studentId))) {
      return "done";
    }
    fromStart = true;
    pull.after = null;
    page = { more: true, count: page.count };
  }
}

/** Where the next page of the student's answers starts. */
interface Pull {
  after: PullPosition | null;
}

/** What the last answer said of the pages. */
interface PageEnd {
  more: boolean;
  count: number;
}

/**
 * Sends one batch, which brings back a page of the student's answers: what
 * the answer said of the pages when it went through, or why the sync stops.
 * Moves `pull` past the page.
 */
async function exchange(
  store: Store,
  studentId: string,
  batch: Attempt[],
  pull: Pull,
  send: typeof fetch,
): Promise<SyncOutcome | PageEnd> {
  const request: SyncRequest = {
    version: SYNC_VERSION,
    attempts: batch,
    after: pull.after,
  };
  let response: Response;
  try {
    response = await whenReachable(() =>
      send(SYNC_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      }),
    );
  } catch (error) {
    if (!isConnectionLost(error)) throw error;
    noteConnectionLost();
    return "offline";
  }
  // With no answer waiting, an ended session costs nothing yet: the student
  // is asked to sign in again when an answer has to go.
  if (response.status === 401) {
    return batch.length === 0 ? "done" : "signed-out";
  }
  if (!response.ok) return "failed";
  const answer = syncResponseSchema.safeParse(
    await response.json().catch(() => undefined),
  );
  if (!answer.success) return "failed";

  const { stored, subjects, pulled, next, more, count } = answer.data;
  // Another tab signed another student in meanwhile, and the cookie is the
  // phone's: the answer is about them, so nothing of it is kept here. Their
  // own sync starts when the app turns to them.
  if (answer.data.studentId !== studentId) return "failed";
  await markSynced(store, studentId, stored);
  await savePulled(store, studentId, pulled);
  await updateStudentSubjects(store, studentId, subjects);
  // A batch the server took none of would only be sent again, and a page
  // that ended where it started would only be asked for again.
  if (batch.length > 0 && !batch.some(({ id }) => stored.includes(id))) {
    return "failed";
  }
  if (more && samePosition(next, pull.after)) return "failed";
  pull.after = next;
  return { more, count };
}

function samePosition(a: PullPosition | null, b: PullPosition | null) {
  return a?.receivedAt === b?.receivedAt && a?.id === b?.id;
}

function inBatches<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );
}

// The syncs running on this page, to start again on request.
const requests = new Set<Runner>();

/** Asks the running sync to send now: after a round, for example. */
export function requestSync(): void {
  for (const runner of requests) runner.start();
}

/**
 * Keeps a student's answers going to the server while the practice app is
 * open: at once, whenever the phone comes back online or the server can be
 * reached again, and on `requestSync()`. One sync runs at a time; a request
 * during one starts another when it ends, so answers saved meanwhile go too.
 * When the session has ended, `onSignedOut` is called and nothing more is
 * sent. Returns a way to stop.
 */
export function keepSynced(
  studentId: string,
  {
    onSignedOut,
    sync = async (id) => syncAnswers(await getStore(), id),
  }: {
    onSignedOut: () => void;
    sync?: (studentId: string) => Promise<SyncOutcome>;
  },
): () => void {
  const runner = runWhenConnected(async (self) => {
    const outcome = await sync(studentId).catch(() => "failed" as const);
    if (outcome === "signed-out" && !self.stopped) {
      stop();
      onSignedOut();
    }
  });
  function stop() {
    requests.delete(runner);
    runner.stop();
  }
  requests.add(runner);
  return stop;
}
