"use client";

import type { ReactNode } from "react";

import { useNewestVersion } from "@/client/use-update";

/**
 * Shows the header while the practice app is opening, but lets nobody use it
 * yet: the page may still load again on a new version, which would close a
 * menu just opened.
 */
export function UsableOnceOpen({ children }: { children: ReactNode }) {
  return <div inert={!useNewestVersion()}>{children}</div>;
}
