// Whether the phone can reach the server, for the pages that need it: the
// teacher's forms and the student's sign-in. A phone in airplane mode may
// leave a request waiting for minutes instead of failing it, so these pages
// ask the phone first and don't send a request it says can't arrive.
//
// They don't stop waiting for a request already sent when the phone goes
// offline: React shows a form's result only once the Server Action's request
// settles, and a request that did reach the server would have its answer
// thrown away (a new student's slip, say).

/** The phone said it's offline, so the request wasn't sent. */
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

/** Sends a request unless the phone is offline, which fails with an OfflineError. */
export async function unlessOffline<T>(request: () => Promise<T>): Promise<T> {
  if (isOffline()) throw new OfflineError();
  return request();
}

/**
 * Whether a failed request means it never reached the server or its answer
 * never came back: the phone was offline (OfflineError), or the browser's
 * fetch() failed, which it does with a TypeError and nothing else does.
 * redirect() and notFound() arrive as their own errors, and a failure on the
 * server as a plain Error.
 */
export function isConnectionLost(error: unknown): boolean {
  return error instanceof OfflineError || error instanceof TypeError;
}
