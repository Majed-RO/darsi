import { type Attempt, attemptSchema } from "@/domain/attempt";
import {
  MAX_SYNC_BATCH,
  SYNC_VERSION,
  syncResponseSchema,
} from "@/domain/sync";

import {
  isConnectionLost,
  isServerUnreachable,
  noteConnectionLost,
  subscribeUnreachable,
  whenReachable,
} from "./connection";
import {
  getStore,
  markSynced,
  type Store,
  updateStudentSubjects,
  waitingAnswers,
} from "./store";

// The phone's side of the sync (ADR 015): sends a student's waiting answers
// to the server, a batch at a time, oldest first, until none waits. Only the
// answers the server says it has leave the queue; whatever fails stays for
// the next sync, so no answer is lost, and the server stores each one once
// however often it's sent.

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
 * Sends a student's waiting answers, batch after batch. Answers the phone
 * saved in a form the server wouldn't accept are left waiting rather than
 * blocking the others; the app never saves one.
 */
export async function syncAnswers(
  store: Store,
  studentId: string,
  send: typeof fetch = fetch,
): Promise<SyncOutcome> {
  for (let sent = false; ; sent = true) {
    // The queue is read and checked once a pass, then sent a batch at a
    // time; answers saved meanwhile are read on the next pass.
    const waiting = (await waitingAnswers(store, studentId)).flatMap(
      (record): Attempt[] => {
        const parsed = attemptSchema.safeParse(record);
        return parsed.success ? [parsed.data] : [];
      },
    );
    if (waiting.length === 0 && sent) return "done";
    // With no answer waiting, one request still goes: its answer brings the
    // student's subjects, and a student whose class has none yet has nothing
    // to answer.
    const batches =
      waiting.length === 0 ? [[]] : inBatches(waiting, MAX_SYNC_BATCH);
    for (const batch of batches) {
      const stop = await sendBatch(store, studentId, batch, send);
      if (stop) return stop;
    }
    if (waiting.length === 0) return "done";
  }
}

/** Sends one batch: nothing when it went through, or why the sync stops. */
async function sendBatch(
  store: Store,
  studentId: string,
  batch: Attempt[],
  send: typeof fetch,
): Promise<SyncOutcome | undefined> {
  let response: Response;
  try {
    response = await whenReachable(() =>
      send(SYNC_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version: SYNC_VERSION, attempts: batch }),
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

  await markSynced(store, studentId, answer.data.stored);
  await updateStudentSubjects(store, studentId, answer.data.subjects);
  // A batch the server took none of would only be sent again.
  if (
    batch.length > 0 &&
    !batch.some(({ id }) => answer.data.stored.includes(id))
  ) {
    return "failed";
  }
  return undefined;
}

function inBatches<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );
}

// The syncs running on this page, to start again on request.
const requests = new Set<() => void>();

/** Asks the running sync to send now: after a round, for example. */
export function requestSync(): void {
  for (const request of requests) request();
}

/**
 * Keeps a student's answers going to the server while the practice app is
 * open: at once, whenever the phone comes back online or the server can be
 * reached again, and on `requestSync()`. One sync runs at a time; a request during one starts
 * another when it ends, so answers saved meanwhile go too. When the session
 * has ended, `onSignedOut` is called and nothing more is sent. Returns a way
 * to stop.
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
  let stopped = false;
  let running = false;
  let again = false;

  async function run(): Promise<void> {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        const outcome = await sync(studentId).catch(() => "failed" as const);
        if (outcome === "signed-out" && !stopped) {
          stop();
          onSignedOut();
          return;
        }
      } while (again && !stopped);
    } finally {
      running = false;
    }
  }

  const start = () => void run();
  // The server can be out of reach while the phone says it's online (Wi-Fi
  // without internet), and then no "online" event comes when it's back: the
  // regular check of the server says so instead.
  const unsubscribe = subscribeUnreachable(() => {
    if (!isServerUnreachable()) start();
  });
  function stop() {
    stopped = true;
    window.removeEventListener("online", start);
    requests.delete(start);
    unsubscribe();
  }

  window.addEventListener("online", start);
  requests.add(start);
  start();
  return stop;
}
