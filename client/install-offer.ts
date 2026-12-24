import { useSyncExternalStore } from "react";

// The browser's offer to install Darsi. Chrome, Edge and Samsung Internet
// tell a page when it can be installed, with an event the page may keep and
// use once, on a tap, to open the phone's install window. Others (Safari,
// Firefox, the browsers inside other apps) never do, so the screens show
// written steps until an offer comes.
//
// The browser decides when to offer: never for an app already installed, and
// sometimes only after the student has used the page for a while.

/** Not in TypeScript's own types: only some browsers have it. */
interface InstallOfferEvent extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * "none": no offer, or it was used and refused. "offered": a tap can open the
 * install window. "accepted": the student agreed, and the phone is adding
 * Darsi, or has added it.
 */
export type InstallOffer = "none" | "offered" | "accepted";

let state: InstallOffer = "none";
let offer: InstallOfferEvent | undefined;
const listeners = new Set<() => void>();

function setState(next: InstallOffer) {
  state = next;
  for (const listener of listeners) listener();
}

// From the moment the page's code runs: the browser doesn't repeat an offer
// that nobody listened to.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Darsi's own button replaces the browser's bar.
    event.preventDefault();
    offer = event as InstallOfferEvent;
    setState("offered");
  });
  // Installed, from Darsi's button or from the browser's menu.
  window.addEventListener("appinstalled", () => {
    offer = undefined;
    setState("accepted");
  });
}

/**
 * Opens the phone's install window. Call it on a tap: browsers refuse it
 * otherwise. An offer works once, so a student who closes the window gets the
 * written steps, until the browser offers again.
 */
export async function install(): Promise<void> {
  const current = offer;
  if (!current) return;
  offer = undefined;
  try {
    const { outcome } = await current.prompt();
    // A new offer may have come while the window was open.
    if (outcome === "accepted") setState("accepted");
    else if (!offer) setState("none");
  } catch {
    if (!offer) setState("none");
  }
}

export function installOffer(): InstallOffer {
  return state;
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** The browser's offer to install Darsi, kept up to date. */
export function useInstallOffer(): InstallOffer {
  return useSyncExternalStore(subscribe, installOffer, () => "none");
}
