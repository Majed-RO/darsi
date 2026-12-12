import type { ComponentProps } from "react";

import { Button } from "./button";
import { Spinner } from "./spinner";

/**
 * A button whose request is running: it keeps its label, adds a spinner
 * before it, and is disabled and marked busy until the answer comes, so a
 * press on a slow phone never looks ignored. Every form's submit button.
 */
export function BusyButton({
  busy,
  disabled,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "asChild"> & { busy: boolean }) {
  return (
    <Button
      {...props}
      disabled={busy || disabled}
      aria-busy={busy || undefined}
    >
      {busy && <Spinner />}
      {children}
    </Button>
  );
}
