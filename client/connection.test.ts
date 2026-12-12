import { notFound, redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The module remembers whether the server was reached, so each test loads a
// fresh copy of it.
type Connection = typeof import("./connection");
let connection: Connection;

// Stand-ins for the browser: navigator.onLine, fetch for the check, and the
// window's "online" event.
let navigator: { onLine: boolean };
let fetch: ReturnType<typeof vi.fn>;
let window: EventTarget;

/** A fetch that never answers, until the check gives up and aborts it. */
function hangingFetch(_: string, init: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init.signal?.addEventListener("abort", () =>
      reject(new DOMException("aborted", "AbortError")),
    );
  });
}

beforeEach(async () => {
  vi.useFakeTimers();
  navigator = { onLine: true };
  fetch = vi.fn(async () => new Response(null));
  vi.stubGlobal("navigator", navigator);
  vi.stubGlobal("fetch", fetch);
  window = new EventTarget();
  vi.stubGlobal("window", window);
  vi.resetModules();
  connection = await import("./connection");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** What a Next.js function that works by throwing throws. */
function thrownBy(call: () => void): unknown {
  try {
    call();
  } catch (error) {
    return error;
  }
  throw new Error("expected a throw");
}

describe("isOffline", () => {
  it("follows navigator.onLine", () => {
    expect(connection.isOffline()).toBe(false);
    navigator.onLine = false;
    expect(connection.isOffline()).toBe(true);
  });
});

describe("canReachServer", () => {
  it("asks for the home page's headers, past every cache", async () => {
    await expect(connection.canReachServer()).resolves.toBe(true);
    expect(fetch).toHaveBeenCalledWith(
      "/",
      expect.objectContaining({ method: "HEAD", cache: "no-store" }),
    );
  });

  it("counts any answer, even an error status", async () => {
    fetch.mockResolvedValue(new Response(null, { status: 503 }));
    await expect(connection.canReachServer()).resolves.toBe(true);
  });

  it("is false when the request fails", async () => {
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(connection.canReachServer()).resolves.toBe(false);
  });

  it("gives up after the time limit", async () => {
    fetch.mockImplementation(hangingFetch);
    const check = connection.canReachServer();
    await vi.advanceTimersByTimeAsync(connection.CHECK_TIMEOUT_MS - 1);
    expect(connection.isServerUnreachable()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(check).resolves.toBe(false);
  });
});

describe("whether the server can be reached", () => {
  it("is remembered and told to listeners", async () => {
    const listener = vi.fn();
    connection.subscribeUnreachable(listener);
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    await connection.canReachServer();
    expect(connection.isServerUnreachable()).toBe(true);
    expect(listener).toHaveBeenCalledOnce();

    // The same answer again changes nothing.
    await connection.canReachServer();
    expect(listener).toHaveBeenCalledOnce();

    fetch.mockResolvedValue(new Response(null));
    await connection.canReachServer();
    expect(connection.isServerUnreachable()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("is checked again until the server answers, then no more", async () => {
    connection.noteConnectionLost();
    expect(connection.isServerUnreachable()).toBe(true);
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));

    await vi.advanceTimersByTimeAsync(connection.RECHECK_MS);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(connection.isServerUnreachable()).toBe(true);

    fetch.mockResolvedValue(new Response(null));
    await vi.advanceTimersByTimeAsync(connection.RECHECK_MS);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(connection.isServerUnreachable()).toBe(false);

    await vi.advanceTimersByTimeAsync(connection.RECHECK_MS * 3);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("isn't marked lost while the phone says it's offline", () => {
    navigator.onLine = false;
    connection.noteConnectionLost();
    expect(connection.isServerUnreachable()).toBe(false);
  });

  it("is checked at once when the phone comes back online", async () => {
    connection.noteConnectionLost();
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledOnce();
    expect(connection.isServerUnreachable()).toBe(false);

    // Already reachable: coming online again asks nothing.
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("stops listeners that unsubscribe", async () => {
    const listener = vi.fn();
    connection.subscribeUnreachable(listener)();
    connection.noteConnectionLost();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("whenReachable", () => {
  it("sends the request after the server answers the check", async () => {
    await expect(connection.whenReachable(async () => "answer")).resolves.toBe(
      "answer",
    );
  });

  it("passes the request's failure on", async () => {
    const failure = new Error("server failure");
    await expect(
      connection.whenReachable(async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);
  });

  it("sends nothing, not even the check, when the phone is offline", async () => {
    navigator.onLine = false;
    const request = vi.fn(async () => "answer");
    await expect(connection.whenReachable(request)).rejects.toBeInstanceOf(
      connection.OfflineError,
    );
    expect(request).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends nothing when the server doesn't answer the check in time", async () => {
    fetch.mockImplementation(hangingFetch);
    const request = vi.fn(async () => "answer");
    const sent = connection.whenReachable(request);
    const failed = expect(sent).rejects.toBeInstanceOf(connection.OfflineError);
    await vi.advanceTimersByTimeAsync(connection.CHECK_TIMEOUT_MS);
    await failed;
    expect(request).not.toHaveBeenCalled();
    expect(connection.isServerUnreachable()).toBe(true);
  });
});

describe("isConnectionLost", () => {
  it("is true when nothing was sent or fetch failed, and only then", () => {
    const { isConnectionLost, OfflineError } = connection;
    expect(isConnectionLost(new OfflineError())).toBe(true);
    expect(isConnectionLost(new TypeError("Failed to fetch"))).toBe(true);
    expect(isConnectionLost(new Error("server failure"))).toBe(false);
    expect(isConnectionLost(thrownBy(() => redirect("/teacher")))).toBe(false);
    expect(isConnectionLost(thrownBy(() => notFound()))).toBe(false);
    expect(isConnectionLost("failed")).toBe(false);
  });
});
