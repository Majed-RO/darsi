import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Both modules remember whether the server was reached, so each test loads
// fresh copies of them.
let connection: typeof import("./connection");
let runWhenConnected: typeof import("./when-connected").runWhenConnected;

let window: EventTarget;
/** Whether the site's pages answer, and whether its API does. */
let server: { pages: boolean; api: boolean };

/** How long a page takes to answer. */
const REQUEST_MS = 20;
/** How long the API takes, which is refused sooner than a page is sent. */
const API_MS = 10;

beforeEach(async () => {
  vi.useFakeTimers();
  server = { pages: true, api: true };
  window = new EventTarget();
  vi.stubGlobal("window", window);
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("fetch", async (url: string) => {
    const isPage = url === "/";
    await new Promise((resolve) =>
      setTimeout(resolve, isPage ? REQUEST_MS : API_MS),
    );
    if (isPage ? server.pages : server.api) return new Response(null);
    throw new TypeError("Failed to fetch");
  });
  vi.resetModules();
  connection = await import("./connection");
  ({ runWhenConnected } = await import("./when-connected"));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A task like the sync: one request, noting when it can't be sent. */
function request() {
  return vi.fn(async () => {
    try {
      await connection.whenReachable(() => fetch("/api/sync"));
    } catch {
      connection.noteConnectionLost();
    }
  });
}

/** Long enough for a run, and far less than the pause between two. */
const oneRun = () => vi.advanceTimersByTimeAsync(REQUEST_MS * 3);

describe("runWhenConnected", () => {
  it("pauses between tries while the site answers and its API doesn't", async () => {
    server.api = false;
    const tasks = [request(), request()] as const;
    const runners = [runWhenConnected(tasks[0])];
    // Out of step, as in a browser: each task's own check finds the site
    // reachable just after the other's request failed, which must not start
    // the other one again at once.
    await vi.advanceTimersByTimeAsync(REQUEST_MS - 5);
    runners.push(runWhenConnected(tasks[1]));
    await vi.advanceTimersByTimeAsync(60_000);

    for (const task of tasks) {
      expect(task.mock.calls.length).toBeGreaterThan(1);
      expect(task.mock.calls.length).toBeLessThanOrEqual(7);
    }
    runners.forEach((runner) => runner.stop());
  });

  it("pauses too after a run asked for while the API doesn't answer", async () => {
    server.api = false;
    const task = request();
    const runner = runWhenConnected(task);
    await oneRun();

    runner.start();
    await oneRun();
    expect(task).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(connection.RECHECK_MS - 1_000);
    expect(task).toHaveBeenCalledTimes(2);
    runner.stop();
  });

  it("runs again once the API answers, then no more", async () => {
    server.api = false;
    const task = request();
    const runner = runWhenConnected(task);
    await vi.advanceTimersByTimeAsync(connection.RECHECK_MS / 2);
    const before = task.mock.calls.length;

    server.api = true;
    await vi.advanceTimersByTimeAsync(connection.RECHECK_MS * 2);
    const after = task.mock.calls.length;
    expect(after).toBeGreaterThan(before);
    expect(connection.isServerUnreachable()).toBe(false);

    await vi.advanceTimersByTimeAsync(connection.RECHECK_MS * 6);
    expect(task).toHaveBeenCalledTimes(after);
    runner.stop();
  });

  it("runs at once when asked, or when the phone comes back online", async () => {
    const task = request();
    const runner = runWhenConnected(task);
    await oneRun();
    expect(task).toHaveBeenCalledTimes(1);

    runner.start();
    await oneRun();
    expect(task).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new Event("online"));
    await oneRun();
    expect(task).toHaveBeenCalledTimes(3);
    runner.stop();
  });

  it("runs at once when the server is back after the pause", async () => {
    const task = request();
    const runner = runWhenConnected(task);
    await vi.advanceTimersByTimeAsync(connection.RECHECK_MS + 1_000);
    expect(task).toHaveBeenCalledTimes(1);

    connection.noteConnectionLost();
    void connection.canReachServer();
    await oneRun();
    expect(task).toHaveBeenCalledTimes(2);
    runner.stop();
  });

  it("starts nothing after it stopped, not even a run that was waiting", async () => {
    server.api = false;
    const task = request();
    const runner = runWhenConnected(task);
    await oneRun();
    // The server is back during the pause: a run waits for its end.
    void connection.canReachServer();
    await oneRun();
    runner.stop();

    server.api = true;
    window.dispatchEvent(new Event("online"));
    runner.start();
    await vi.advanceTimersByTimeAsync(connection.RECHECK_MS * 3);
    expect(task).toHaveBeenCalledTimes(1);
  });
});
