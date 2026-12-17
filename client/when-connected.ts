import { isServerUnreachable, subscribeUnreachable } from "./connection";

// Work the practice app and the sign-in page do with the server while they're
// open: at once, and again whenever the phone comes back online or the
// server can be reached again. The server can be out of reach while the
// phone says it's online (Wi-Fi without internet), and then no "online"
// event comes when it's back: the regular check of the server says so
// instead (client/connection.ts).

export interface Runner {
  /** Runs the work now, or once more after the run in progress. */
  start: () => void;
  /** No more runs, whatever happens. */
  stop: () => void;
  readonly stopped: boolean;
}

/**
 * Runs `task` at once, whenever the phone comes back online or the server
 * can be reached again, and on `start()`. One run at a time: a start during
 * one runs it once more when it ends. A run that throws is left for the next
 * occasion.
 */
export function runWhenConnected(
  task: (runner: Runner) => Promise<void>,
): Runner {
  let running = false;
  let again = false;
  let stopped = false;

  async function run(): Promise<void> {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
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
    if (!isServerUnreachable()) start();
  });
  const runner: Runner = {
    start,
    stop() {
      stopped = true;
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
