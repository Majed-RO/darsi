"use client";

import { useOnline } from "@/client/use-online";
import { useWaitingCount } from "@/client/use-waiting-count";
import { SyncStatus } from "@/ui/sync-status";

// The practice app's sync state, read from the browser and the phone-side store.
export function PracticeStatus() {
  const online = useOnline();
  const waiting = useWaitingCount();
  return <SyncStatus online={online} waiting={waiting} />;
}
