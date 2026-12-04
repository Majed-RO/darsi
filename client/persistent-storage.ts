// Asks the browser to keep Darsi's data when the phone runs low on space
// (ADR 013). Without it, the browser may clear IndexedDB, and answers that
// haven't been sent yet would be lost. Chrome never asks the student: it
// decides by itself, and usually agrees once Darsi is installed on the home
// screen.

/**
 * "persistent": the browser keeps the data until the user clears it.
 * "may-be-cleared": the browser may clear it when space runs low.
 * "unsupported": the browser can't tell.
 */
export type StorageProtection = "persistent" | "may-be-cleared" | "unsupported";

/** Asks for persistent storage, unless it's already granted, and says how it went. */
export async function protectStorage(
  storage: StorageManager | undefined = navigator.storage,
): Promise<StorageProtection> {
  // Older browsers have no storage manager, or one without these methods.
  if (storage?.persist === undefined || storage.persisted === undefined) {
    return "unsupported";
  }
  if (await storage.persisted()) return "persistent";
  return (await storage.persist()) ? "persistent" : "may-be-cleared";
}
