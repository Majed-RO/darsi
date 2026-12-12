"use client";

import { useEffect } from "react";

import { canReachServer, isOffline } from "@/client/connection";

/** What decides whether a click on a link is checked first. */
export type LinkClick = {
  /** The link's address, resolved (an anchor's `href` property). */
  href: string;
  /** The anchor's `target` attribute, "" when it has none. */
  target: string;
  download: boolean;
  /** 0 for the main button. */
  button: number;
  /** Ctrl, Shift, Alt or Meta held: the browser opens it elsewhere. */
  modified: boolean;
};

/**
 * Whether a link click moves this tab to another page of Darsi, so it needs
 * the server: same origin, same tab, main button, not a download, and not a
 * jump within the page.
 */
export function needsServer(click: LinkClick, current: URL): boolean {
  if (click.button !== 0 || click.modified || click.download) return false;
  if (click.target !== "" && click.target !== "_self") return false;
  const url = new URL(click.href, current);
  if (url.origin !== current.origin) return false;
  const samePage =
    url.pathname === current.pathname && url.search === current.search;
  return !(samePage && url.hash !== "");
}

/**
 * On the pages that need the server (the teacher's pages), a link to another
 * page is followed only once the phone is online and the server answers a
 * short check (client/connection.ts). Otherwise the
 * page stays, and the offline line says why, within seconds instead of the
 * minute or more a phone can leave a page's request waiting.
 *
 * It listens to every click before the page does: a click it checks is
 * stopped, then, once the server answered, repeated, so each link moves as
 * it would have (a Link with the router, a plain <a> with a full page load).
 * Next.js's Link ignores a click that was already stopped.
 */
export function ReachableLinks() {
  useEffect(() => {
    // The repeated click, which goes through unchecked.
    let repeating: HTMLAnchorElement | undefined;
    // The link to follow once the check answers: the last one clicked, so a
    // second click during the check changes where it goes.
    let latest: HTMLAnchorElement | undefined;
    // The page the click was on: if the teacher moved away meanwhile (the
    // browser's Back), the old click isn't followed.
    let clickedOn = "";
    // False once the teacher's pages are left altogether.
    let active = true;

    function onClick(event: MouseEvent) {
      const anchor =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor === repeating || event.defaultPrevented) return;
      const click: LinkClick = {
        href: anchor.href,
        target: anchor.getAttribute("target") ?? "",
        download: anchor.hasAttribute("download"),
        button: event.button,
        modified:
          event.ctrlKey || event.shiftKey || event.altKey || event.metaKey,
      };
      if (!needsServer(click, new URL(window.location.href))) return;

      event.preventDefault();
      const checking = latest !== undefined;
      latest?.removeAttribute("aria-busy");
      latest = anchor;
      clickedOn = window.location.href;
      anchor.setAttribute("aria-busy", "true");
      // One check at a time; it follows whichever link is latest when it ends.
      if (!checking) void follow();
    }

    async function follow() {
      // An offline phone shows the line by itself; a failed check sets it.
      const reachable = !isOffline() && (await canReachServer());
      const anchor = latest;
      latest = undefined;
      anchor?.removeAttribute("aria-busy");
      if (!anchor || !reachable || !active) return;
      if (window.location.href !== clickedOn) return;
      // click() runs the click's listeners before it returns.
      repeating = anchor;
      anchor.click();
      repeating = undefined;
    }

    document.addEventListener("click", onClick, true);
    return () => {
      active = false;
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  return null;
}
