import { LoaderCircle } from "lucide-react";
import { cn } from "cn";

/**
 * A turning circle that says "wait". It's only decoration: the text beside it,
 * or its button's `aria-busy`, says what's happening. It stands still for
 * people who ask their phone for less motion.
 */
export function Spinner({ className }: { className?: string }) {
  return (
    <LoaderCircle
      aria-hidden="true"
      className={cn("size-4 shrink-0 motion-safe:animate-spin", className)}
    />
  );
}
