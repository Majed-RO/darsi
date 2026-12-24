import {
  isServerUnreachable,
  RECHECK_MS,
  subscribeUnreachable,
} from "./connection";

// Work the practice app and the sign-in page do with the server while they're
// open: at once, and again whenever the phone comes back online or the
// server can be reached again. The server can be out of reach while the
// phone says it's online (Wi-Fi without internet), and then no "online"
// event comes when it's back: the regular check of the server says so
// instead (client/connection.ts).
//
// That check only asks for a page, so it can pass while the work's own
// requests fail. Every piece of work makes the check before its requests, so
// without a pause, the sync's check would start the students check, whose
// check would start the sync, and so on, many times a second. So the news
// that the server is back starts a run only once RECHECK_MS have passed
// since the last one started; until then, the run waits.

export interface Runner {
  /** Runs the work now, or once more after the run in progress. */
  start: () => void;
  /** No more runs, whatever happens. */
  stop: () => void;
  readonly stopped: boolean;
}

/**
 * Runs `task` at once, whenever the phone comes back online or the server
 * can be reached again (after a pause, see above), and on `start()`. One run
 * at a time: a start during one runs it once more when it ends. A run that
 * throws is left for the next occasion.
 */
export function runWhenConnected(
  task: (runner: Runner) => Promise<void>,
): Runner {
  let running = false;
  let again = false;
  let stopped = false;
  // Set for RECHECK_MS after a run starts.
  let pause: ReturnType<typeof setTimeout> | undefined;
  // The server was reached again during the pause: run when it ends.
  let waiting = false;

  function beginPause(): void {
    clearTimeout(pause);
    waiting = false;
    pause = setTimeout(() => {
      pause = undefined;
      if (waiting) start();
    }, RECHECK_MS);
  }

  async function run(): Promise<void> {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        beginPause();
        await task(runner).catch(() => {});
      } while (again && !stopped);
    } finally {
      running = false;
    }
  }

  const start = () => {
    if (!stopped) void run();
  };
  const unsubscribe = subscribeUnreachable(() => {
    if (isServerUnreachable()) return;
    if (pause === undefined) start();
    else waiting = true;
  });
  const runner: Runner = {
    start,
    stop() {
      stopped = true;
      clearTimeout(pause);
      window.removeEventListener("online", start);
      unsubscribe();
    },
    get stopped() {
      return stopped;
    },
  };

  window.addEventListener("online", start);
  start();
  return runner;
}
