import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * Whether the phone has a network. `false` is certain (airplane mode, no
 * signal); `true` isn't a promise that the server answers: a phone on Wi-Fi
 * without internet still counts as online.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    // The page is prerendered once for everyone, as if online.
    () => true,
  );
}
