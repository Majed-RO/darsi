import { expect, type Locator, type Page } from "@playwright/test";

import { hashPinForLock } from "@/client/pin-lock-hash";

/**
 * The practice app's sync line, in its header. Scoped there because a page
 * still loading shows another status, the "جارٍ التحميل…" placeholder.
 */
export function syncLine(page: Page): Locator {
  return page.getByRole("banner").getByRole("status");
}

/**
 * Waits until the practice app is saved on the "phone": its service worker
 * is active, which happens only after every listed file is in the cache.
 * Call it on a practice page before going offline.
 */
export async function waitForOfflineCopy(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
}

/**
 * Waits until Darsi's plain address leads to the practice app offline: its
 * worker (public/home-worker.js) is active. Call it on a practice page.
 */
export async function waitForHomeWorker(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const all = await navigator.serviceWorker.getRegistrations();
        const home = all.find((r) => new URL(r.scope).pathname === "/");
        return home?.active?.state;
      }),
    )
    .toBe("activated");
}

/**
 * Waits until the practice page has created the phone-side store. Opening it
 * sooner, without a version, would create an empty one in its place. It polls
 * from here because `page.waitForFunction` doesn't wait for an async check:
 * it takes the promise itself as a yes.
 */
async function storeCreated(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await indexedDB.databases()).map((db) => db.name),
      ),
    )
    .toContain("darsi");
}

/**
 * Puts `count` waiting answers for a synthetic student in the phone-side
 * store, and makes that student the current one. It writes the store's rows
 * directly (client/store.ts), until the practice screen can create answers.
 * Call it on a practice page, which creates the store.
 */
export async function seedWaitingAnswers(
  page: Page,
  studentId: string,
  count: number,
): Promise<void> {
  await storeCreated(page);
  await page.evaluate(
    async ({ studentId, count }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("darsi");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const tx = db.transaction(["attempts", "device"], "readwrite");
      for (let n = 0; n < count; n++) {
        const attempt = {
          id: crypto.randomUUID(),
          studentId,
          answeredAt: new Date(Date.UTC(2026, 11, 4, 10, n)).toISOString(),
        };
        tx.objectStore("attempts").put({
          id: attempt.id,
          studentId,
          status: "waiting",
          attempt,
        });
      }
      tx.objectStore("device").put(studentId, "currentStudentId");
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { studentId, count },
  );
}

/** The PIN of the student `storeStudent` stores. */
export const STORED_PIN = "2580";

/**
 * Makes a synthetic student the phone's current one, as a sign-in would
 * leave them (client/store.ts), with these subjects; `undefined` stands for
 * a phone that signed in before subjects were sent. The practice app reads
 * only the phone, so its screens can be tested without a server session.
 * Call it on a practice page, which creates the store, then reload. As after
 * a sign-in, the app lock is open in this tab (client/app-lock.ts); any other
 * tab asks for the student's PIN, `STORED_PIN`.
 */
export async function storeStudent(
  page: Page,
  subjects:
    { curriculum: string; subject: string; grade: number }[] | undefined,
): Promise<void> {
  await storeCreated(page);
  // The server doesn't know this student: its answer to a sync would be that
  // their session ended, which opens the sign-in page.
  await page
    .context()
    .route("**/api/sync", (route) => route.fulfill({ status: 503 }));
  const pinLockHash = await hashPinForLock(STORED_PIN);
  await page.evaluate(
    async ({ subjects, pinLockHash }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("darsi");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const tx = db.transaction(["students", "device"], "readwrite");
      const id = crypto.randomUUID();
      const signedInAt = new Date().toISOString();
      tx.objectStore("students").put({
        id,
        signInCode: "48291735",
        displayName: "سلمى",
        className: "7A",
        subjects,
        pinLockHash,
        signedInAt,
      });
      tx.objectStore("device").put(id, "currentStudentId");
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      sessionStorage.setItem(
        "darsi-unlocked",
        JSON.stringify({
          signIn: `${id} ${signedInAt}`,
          lastUsedAt: Date.now(),
        }),
      );
    },
    { subjects, pinLockHash },
  );
}

/** Every path the service workers have stored in the browser's caches. */
export async function cachedPaths(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const paths: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        paths.push(new URL(request.url).pathname);
      }
    }
    return paths;
  });
}

/** The scripts the service workers have stored, with their text. */
export async function cachedScripts(
  page: Page,
): Promise<{ path: string; text: string }[]> {
  return page.evaluate(async () => {
    const scripts: { path: string; text: string }[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const path = new URL(request.url).pathname;
        const response = await cache.match(request);
        if (path.endsWith(".js") && response) {
          scripts.push({ path, text: await response.text() });
        }
      }
    }
    return scripts;
  });
}
