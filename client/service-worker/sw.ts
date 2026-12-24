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

import {
  isOpenElsewhere,
  isTooLate,
  isUpdateRequest,
  type UpdateAnswer,
  type UpdateRequest,
} from "../update-request";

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
  // A new version waits until Darsi is closed, or until a page that's opening
  // asks for it (below), so it never replaces the code of a page that is in
  // use, in the middle of a session.
  skipWaiting: false,
  clientsClaim: false,
  disableDevLogs: true,
});

// A practice page that's opening asks this version, already downloaded, to
// take over (client/update.ts). Only this worker knows every page that's open,
// whatever version each one came from.
async function takeOverFor(
  event: ExtendableMessageEvent,
  request: UpdateRequest,
): Promise<void> {
  const asking = event.source;
  if (!(asking instanceof Client)) return;
  const pages = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const takesOver: UpdateAnswer =
    !isTooLate(request, Date.now()) && !isOpenElsewhere(pages, asking.id);
  event.ports[0]?.postMessage(takesOver);
  if (takesOver) await self.skipWaiting();
}

self.addEventListener("message", (event) => {
  const request: unknown = event.data;
  if (isUpdateRequest(request)) event.waitUntil(takeOverFor(event, request));
});

serwist.addEventListeners();
