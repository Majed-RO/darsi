import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

// Small pieces the template review page's sections share.

/** A short state or property beside a heading. */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap">
      {children}
    </span>
  );
}

/** An ID as the content's files write it. */
export function Id({ children }: { children: string }) {
  return (
    <bdi dir="ltr">
      <code>{children}</code>
    </bdi>
  );
}

/**
 * A part of the page that opens on demand: a skill or a library. Only one is
 * open at a time, so the page stays short: they share a `name`, and the
 * browser closes the open one when another opens. While one is open, its
 * summary stays at the top of the screen, so it can be closed from anywhere
 * inside it. `OpenFromHash` opens the one the address names.
 *
 * When the address names a part inside a section, the browser opens the
 * section itself as the page loads, so React finds `open` set before it
 * takes over: `suppressHydrationWarning` tells it that's expected.
 */
export function Section({
  id,
  summary,
  children,
}: {
  id: string;
  summary: ReactNode;
  children: ReactNode;
}) {
  return (
    <details
      id={id}
      name="review-section"
      data-section
      suppressHydrationWarning
      className="group scroll-mt-2 rounded-xl border"
    >
      <summary className="sticky top-0 z-10 flex cursor-pointer list-none items-center gap-2 rounded-xl bg-background p-4 group-open:rounded-b-none group-open:border-b [&::-webkit-details-marker]:hidden">
        <ChevronDown
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform group-open:rotate-180"
        />
        {summary}
      </summary>
      <div className="flex flex-col gap-3 p-4">{children}</div>
    </details>
  );
}
