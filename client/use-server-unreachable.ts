import { useSyncExternalStore } from "react";

import { isServerUnreachable, subscribeUnreachable } from "./connection";

/**
 * Whether the last check or request couldn't reach the server, kept current
 * (client/connection.ts). Pages are rendered as reachable until a request
 * says otherwise.
 */
export function useServerUnreachable(): boolean {
  return useSyncExternalStore(
    subscribeUnreachable,
    isServerUnreachable,
    () => false,
  );
}
