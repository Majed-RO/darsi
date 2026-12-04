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
