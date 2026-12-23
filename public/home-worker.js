// Without internet, typing Darsi's address opens the practice app, which is on
// the phone, instead of the browser's "no internet" page (ADR 013).
//
// This second service worker is apart from the practice app's (sw.js), which
// controls /practice alone. A worker for the address "/" covers the whole
// site, so this one answers for the home page and nothing else, only when the
// network fails, and keeps nothing on the phone: the sign-in and teacher pages
// always come from the server.
//
// Written by hand and served as it is: it has nothing to bundle.

self.addEventListener("install", () => {
  // It holds no files, so a new version can take over at once.
  self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate") return;
  if (new URL(request.url).pathname !== "/") return;
  event.respondWith(fetch(request).catch(() => Response.redirect("/practice")));
});
