import { ar } from "@/messages/ar";

import type { ConnectionState } from "./connection";

/**
 * Under a form's button: its last request didn't get through. Hidden while
 * the form tries again, since that answer isn't known yet.
 */
export function ConnectionLost({
  state,
  pending,
}: {
  state: ConnectionState;
  pending: boolean;
}) {
  if (pending || !state.connectionLost) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {ar.common.connectionLost}
    </p>
  );
}
