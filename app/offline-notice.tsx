"use client";

import { WifiOff } from "lucide-react";

import { useOnline } from "@/client/use-online";
import { ar } from "@/messages/ar";

/**
 * A line at the top of the pages that need the server (the teacher's pages
 * and the student's sign-in) while the phone is offline, so a press or a link
 * that can't work says why. The practice app has its own sync line.
 */
export function OfflineNotice() {
  const online = useOnline();
  if (online) return null;
  return (
    <p
      role="status"
      className="flex items-center justify-center gap-2 bg-muted px-4 py-2 text-sm"
    >
      <WifiOff aria-hidden="true" className="size-4 shrink-0" />
      {ar.common.offline}
    </p>
  );
}
