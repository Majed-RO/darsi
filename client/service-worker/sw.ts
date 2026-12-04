// The service worker that keeps the practice app on the phone, so it opens
// without a connection after one visit (ADR 013). `serwist build` bundles it
// into public/sw.js and puts the list of files to keep in place of
// self.__SW_MANIFEST. It's registered with the scope /practice, so it never
// controls the sign-in or teacher pages.
//
// Only the listed files are served from the phone, always from the phone:
// every other request (the API, the sign-in pages, anything new) goes to the
// network as if there were no service worker.
import { Serwist, type PrecacheEntry, type SerwistGlobalConfig } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: {
    // Removes the files of older versions once this one is in use.
    cleanupOutdatedCaches: true,
    // The practice app's screens change the address without asking the server
    // (/practice?skill=…), so reopening one opens the same page. Next.js's
    // `_rsc` parameter marks a request for server data, which is never cached.
    ignoreURLParametersMatching: [/^(?!_rsc$)/],
  },
  // A new version waits until Darsi is closed, so it never replaces the code
  // of a page that is open, in the middle of a session.
  skipWaiting: false,
  clientsClaim: false,
  disableDevLogs: true,
});

serwist.addEventListeners();
