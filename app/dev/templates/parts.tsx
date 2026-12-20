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
