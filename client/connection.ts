// Whether the phone can reach the server, for the pages that need it: the
// teacher's forms and the student's sign-in. A phone can leave a request
// waiting for a minute or more instead of failing it: in airplane mode, on
// Wi-Fi without internet, on mobile data that shows signal but carries
// nothing, or on a computer whose virtual network adapters (Docker, a VPN)
// keep the browser believing it's online. So these pages don't send a request
// that can't arrive: they ask the phone, then the server itself, briefly.
//
// They don't stop waiting for a request already sent: React shows a form's
// result only once the Server Action's request settles, and a request that
// did reach the server would have its answer thrown away (a new student's
// slip, say).

/** How long the server has to answer the check before a request. */
export const CHECK_TIMEOUT_MS = 5_000;
/** While the server can't be reached, how often to check again. */
export const RECHECK_MS = 10_000;

/** The phone is offline or the server didn't answer, so nothing was sent. */
export class OfflineError extends Error {
  override name = "OfflineError";
}

/**
 * Whether the phone says it's offline (airplane mode, no network at all).
 * `navigator.onLine` can't promise the server is reachable when it's true,
 * but when it's false, nothing is.
 */
export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

// Whether the last check or request couldn't reach the server, for the
// offline line, with the pages that show it listening.
let unreachable = false;
let recheck: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function setUnreachable(value: boolean) {
  if (value && recheck === undefined) {
    recheck = setTimeout(() => {
      recheck = undefined;
      void canReachServer();
    }, RECHECK_MS);
  }
  if (!value && recheck !== undefined) {
    clearTimeout(recheck);
    recheck = undefined;
  }
  if (unreachable === value) return;
  unreachable = value;
  for (const listener of listeners) listener();
}

/**
 * Asks the server for the home page's headers (a static page Vercel serves
 * from its edge), giving up after CHECK_TIMEOUT_MS. Any answer counts, even
 * an error status: the server was reached.
 */
export async function canReachServer(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  try {
    await fetch("/", {
      method: "HEAD",
      cache: "no-store",
      signal: controller.signal,
    });
    setUnreachable(false);
    return true;
  } catch {
    setUnreachable(true);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A request failed to reach the server: show the line until a check passes.
 * Not while the phone says it's offline: the line shows that by itself, and
 * goes as soon as the phone is back online.
 */
export function noteConnectionLost(): void {
  if (!isOffline()) setUnreachable(true);
}

// When the phone comes back online, check at once instead of at the next
// recheck, so the line doesn't stay for up to RECHECK_MS.
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    if (unreachable) void canReachServer();
  });
}

/**
 * Sends a request only when the phone is online and the server answers the
 * check; otherwise fails with an OfflineError, having sent nothing.
 */
export async function whenReachable<T>(request: () => Promise<T>): Promise<T> {
  if (isOffline() || !(await canReachServer())) throw new OfflineError();
  return request();
}

/** Whether the last check or request couldn't reach the server. */
export function isServerUnreachable(): boolean {
  return unreachable;
}

/** Calls `listener` whenever isServerUnreachable() changes. */
export function subscribeUnreachable(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Whether a failed request means it never reached the server or its answer
 * never came back: nothing was sent (OfflineError), or the browser's fetch()
 * failed, which it does with a TypeError and nothing else does. redirect()
 * and notFound() arrive as their own errors, and a failure on the server as
 * a plain Error.
 */
export function isConnectionLost(error: unknown): boolean {
  return error instanceof OfflineError || error instanceof TypeError;
}
