"use client";

import { useEffect } from "react";

import { protectStorage } from "@/client/persistent-storage";
import { setUpServiceWorker } from "@/client/register-service-worker";

// Sets up offline use when the practice app opens (ADR 013). Renders nothing.
export function OfflineSetup() {
  useEffect(() => {
    // A failure only means no offline copy, or no protected storage, this
    // time; the page itself works, and the next opening tries again.
    setUpServiceWorker().catch(() => {});
    protectStorage().catch(() => {});
  }, []);

  return null;
}
