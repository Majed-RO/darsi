import { cn } from "cn";

import { ar } from "@/messages/ar";

import { Spinner } from "./spinner";

/**
 * Stands in for a part of a page that waits for its data (a `<Suspense>`
 * fallback), so it never stays blank: a spinner and "Loading…".
 */
export function Loading({
  label = ar.common.loading,
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <p
      role="status"
      className={cn("flex items-center gap-2 text-muted-foreground", className)}
    >
      <Spinner />
      {label}
    </p>
  );
}
