"use client";

import { useEffect } from "react";

/**
 * Keeps the reviewer's place on the template review page. It opens the part
 * the address's `#` names, with every section around it, and shows it; when
 * a section (`data-section`) is opened, it writes its ID after `#`, so a
 * reload, a content edit that reloads the page, or the next examples keep
 * that section open; and it marks the open section's link in the contents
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
    const show = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id === "" ? null : document.getElementById(id);
      if (!target) return;
      for (let at: HTMLElement | null = target; at; at = at.parentElement)
        if (at instanceof HTMLDetailsElement) at.open = true;
      target.scrollIntoView();
    };
    const toggled = (event: Event) => {
      const section = event.target;
      if (
        !(section instanceof HTMLDetailsElement) ||
        section.dataset.section === undefined
      )
        return;
      markCurrent();
      if (section.open && window.location.hash !== `#${section.id}`)
        window.history.replaceState(window.history.state, "", `#${section.id}`);
    };
    // A link to the part already named after `#` changes nothing in the
    // address, so no `hashchange` follows: show it again after the click.
    const clicked = (event: MouseEvent) => {
      const link =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (link?.hash && link.hash === window.location.hash)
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
