import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/**
 * The page address's hash ("#…", or "" for none), kept up to date when a
 * link, the back button or the student changes it; `undefined` while the
 * page is built on the server, which has no address to read.
 */
export function useLocationHash(): string | undefined {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => undefined,
  );
}
