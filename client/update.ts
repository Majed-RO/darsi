// Uses a new version of the practice app that the phone has already
// downloaded, each time the app opens (ADR 013). Left alone, the browser uses
// it only once every practice page is closed, and on a phone a tab can stay in
// the browser for weeks.
//
// Only while a page is opening, before it shows anything, so no page changes
// under a student who is using it.
import { isTooLate, type UpdateAnswer, updateRequest } from "./update-request";

/** After this, the page opens on the version it has. */
export const UPDATE_LIMIT_MS = 3000;

/** Where the practice app's service worker is registered. */
const SCOPE = "/practice";

type Workers = Pick<
  ServiceWorkerContainer,
  "controller" | "getRegistration" | "addEventListener"
>;

/**
 * Asks a downloaded version, if there is one, to take over from the version
 * this page came from. True once it has: the page must then load again.
 * False when there's nothing new, when the practice app is open in another
 * page, or when it takes too long; the next opening tries again.
 */
export async function switchToUpdate(
  workers: Workers | undefined = globalThis.navigator?.serviceWorker,
): Promise<boolean> {
  // A page that came from the server is the newest already.
  if (!workers?.controller) return false;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), UPDATE_LIMIT_MS);
  });
  try {
    const until = Date.now() + UPDATE_LIMIT_MS;
    return await Promise.race([askUpdate(workers, until), tooLong]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function askUpdate(workers: Workers, until: number): Promise<boolean> {
  const waiting = (await workers.getRegistration(SCOPE))?.waiting;
  const request = updateRequest(until);
  // Too late, the page is already in use.
  if (!waiting || isTooLate(request, Date.now())) return false;

  // Listened to before asking, since it can come right after the answer.
  const tookOver = new Promise<true>((resolve) => {
    workers.addEventListener("controllerchange", () => resolve(true), {
      once: true,
    });
  });
  const { port1, port2 } = new MessageChannel();
  const answer = new Promise<UpdateAnswer>((resolve) => {
    port1.onmessage = ({ data }: MessageEvent<UpdateAnswer>) => resolve(data);
  });
  waiting.postMessage(request, [port2]);
  try {
    return (await answer) && (await tookOver);
  } finally {
    port1.close();
  }
}
