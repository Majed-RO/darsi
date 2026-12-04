"use client";

import { useEffect, useState } from "react";

import {
  protectStorage,
  type StorageProtection,
} from "@/client/persistent-storage";
import { ar } from "@/messages/ar";

// Temporary, until the practice screen replaces this page: shows whether the
// browser keeps this phone's data, so it can be checked on a real phone
// without developer tools.
export function StorageCheck() {
  const [protection, setProtection] = useState<StorageProtection>();

  useEffect(() => {
    protectStorage()
      .then(setProtection)
      .catch(() => setProtection("unsupported"));
  }, []);

  return (
    <p className="flex gap-1 text-sm text-muted-foreground">
      <span>{ar.practice.storageCheck.label}</span>
      {protection && <span>{ar.practice.storageCheck[protection]}</span>}
    </p>
  );
}
