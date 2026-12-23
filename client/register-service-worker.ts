// Registers the service worker that keeps the practice app on the phone
// (ADR 013). The scope /practice means it only ever controls the practice
// app; the sign-in and teacher pages always come from the server. Once that
// copy is there, a second worker (public/home-worker.js) leads Darsi's plain
// address to it when there's no internet.
//
// Only production builds have a service worker (`pnpm build` writes
// public/sw.js). In development, one left over from an earlier production
// run on the same address would serve old copies of the practice app, so it's
// removed instead.
export async function setUpServiceWorker(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;

  if (process.env.NODE_ENV !== "production") {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((r) => r.unregister()));
    return;
  }

  await navigator.serviceWorker.register("/sw.js", {
    scope: "/practice",
    // The browser always checks the server for a new sw.js, never its own
    // HTTP cache, so a new version is found on the next opening.
    updateViaCache: "none",
  });

  // The practice app's worker is ready once every file is on the phone.
  await navigator.serviceWorker.ready;
  await navigator.serviceWorker.register("/home-worker.js", {
    scope: "/",
    updateViaCache: "none",
  });
}
