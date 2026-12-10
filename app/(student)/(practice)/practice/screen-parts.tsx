"use client";

import { ArrowRight } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

// Pieces every screen of the practice app uses.

/**
 * A screen's title. A new screen opens at the top, with the focus on its
 * title, so a screen reader starts reading there, as on a new page.
 */
export function ScreenTitle({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    ref.current?.focus();
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1} className="text-2xl font-bold outline-none">
      {children}
    </h1>
  );
}

/** The way back to the screen above, named after it. */
export function BackLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      className="flex w-fit items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline"
    >
      {/* In a right-to-left page, back points right. */}
      <ArrowRight aria-hidden="true" className="size-4" />
      {children}
    </a>
  );
}

/** A short label beside a title, such as "review" or "draft". */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium">
      {children}
    </span>
  );
}
