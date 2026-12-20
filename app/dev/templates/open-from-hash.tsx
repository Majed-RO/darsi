"use client";

import { useEffect } from "react";

/** Room left above what a link lands on, below the open section's summary. */
const ROOM_BELOW_SUMMARY = 8;

/** How long after a jump a summary that grows is measured again. */
const SETTLING_MS = 3000;

/**
 * The element the address's `#` names, if any. A hand-typed `#` can hold a
 * malformed escape, such as `#%`, which names nothing.
 */
function hashTarget(): HTMLElement | null {
  let id: string;
  try {
    id = decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return null;
  }
  return id === "" ? null : document.getElementById(id);
}

/**
 * Keeps the reviewer's place on the template review page. It opens the part
 * the address's `#` names, with every section around it, and shows it below
 * its section's sticky summary; when a section (`data-section`) is opened,
 * it writes its ID after `#`, unless `#` already names a part inside it, so a
 * reload, a content edit that reloads the page, or the next examples keep
 * the reviewer's place; it adds `#` to a link marked `data-keep-place` when
 * it's followed; and it marks the open section's link in the contents
 * (`contentsId`) as the current location.
 */
export function OpenFromHash({ contentsId }: { contentsId: string }) {
  useEffect(() => {
    const markCurrent = () => {
      const open = document.querySelector("details[data-section][open]");
      const contents = document.getElementById(contentsId);
      if (!contents) return;
      for (const link of contents.querySelectorAll("a[aria-current]"))
        link.removeAttribute("aria-current");
      if (open)
        contents
          .querySelector(`a[href="#${CSS.escape(open.id)}"]`)
          ?.setAttribute("aria-current", "location");
    };
    const scrollTo = (target: HTMLElement) => {
      // A long title makes the summary taller than the room the page keeps.
      const section = target.parentElement?.closest("details[data-section]");
      const summary = section?.querySelector(":scope > summary");
      if (summary)
        target.style.scrollMarginTop = `${summary.getBoundingClientRect().height + ROOM_BELOW_SUMMARY}px`;
      target.scrollIntoView();
    };
    const show = () => {
      const target = hashTarget();
      if (!target) return;
      for (let at: HTMLElement | null = target; at; at = at.parentElement)
        if (at instanceof HTMLDetailsElement) at.open = true;
      scrollTo(target);
      // While the page settles (its font arriving, say), a title can wrap
      // onto more lines: for a moment, a summary that grows is measured
      // again, as long as the address still names the target.
      const summary = target.parentElement
        ?.closest("details[data-section]")
        ?.querySelector(":scope > summary");
      if (!summary) return;
      let height = summary.getBoundingClientRect().height;
      const observer = new ResizeObserver(() => {
        const now = summary.getBoundingClientRect().height;
        if (now === height) return;
        height = now;
        if (hashTarget() === target) scrollTo(target);
      });
      observer.observe(summary);
      window.setTimeout(() => observer.disconnect(), SETTLING_MS);
    };
    const toggled = (event: Event) => {
      const section = event.target;
      if (
        !(section instanceof HTMLDetailsElement) ||
        section.dataset.section === undefined
      )
        return;
      markCurrent();
      if (section.open && !section.contains(hashTarget()))
        window.history.replaceState(window.history.state, "", `#${section.id}`);
    };
    const clicked = (event: MouseEvent) => {
      const link =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (!link) return;
      // The link is followed after this, with the place added.
      if (link.dataset.keepPlace !== undefined && window.location.hash)
        link.hash = window.location.hash;
      // A link to the part already named after `#` changes nothing in the
      // address, so no `hashchange` follows: show it again after the click.
      else if (link.hash && link.hash === window.location.hash)
        window.setTimeout(show);
    };
    show();
    markCurrent();
    window.addEventListener("hashchange", show);
    // `toggle` doesn't bubble, so it's heard while it goes down.
    document.addEventListener("toggle", toggled, true);
    document.addEventListener("click", clicked);
    return () => {
      window.removeEventListener("hashchange", show);
      document.removeEventListener("toggle", toggled, true);
      document.removeEventListener("click", clicked);
    };
  }, [contentsId]);
  return null;
}
