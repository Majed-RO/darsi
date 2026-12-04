import type { Page } from "@playwright/test";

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
  await page.waitForFunction(async () =>
    (await indexedDB.databases()).some((db) => db.name === "darsi"),
  );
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
