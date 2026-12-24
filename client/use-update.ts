import { useEffect, useState } from "react";

import { switchToUpdate } from "./update";

// Once per page: a page that's already in use never switches.
let opening: Promise<boolean> | undefined;

/**
 * Whether the practice app may show its screens: false while the page is
 * opening, until a new version the phone has downloaded is used, if there is
 * one. The page then loads again, at the same address, on the new version.
 */
export function useNewestVersion(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let shown = true;
    opening ??= switchToUpdate();
    void opening.then((switched) => {
      if (switched) window.location.reload();
      else if (shown) setReady(true);
    });
    return () => {
      shown = false;
    };
  }, []);
  return ready;
}
