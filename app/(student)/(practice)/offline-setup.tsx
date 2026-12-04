"use client";

import { useEffect } from "react";

import { setUpServiceWorker } from "@/client/register-service-worker";

// Sets up offline use when the practice app opens (ADR 013). Renders nothing.
export function OfflineSetup() {
  useEffect(() => {
    // A failed registration only means no offline copy this time; the page
    // itself works, and the next opening tries again.
    setUpServiceWorker().catch(() => {});
  }, []);

  return null;
}
