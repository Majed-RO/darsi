// A unit's content version (ADR 007): a hash of every file in the unit's
// folder, with their paths. The same files always give the same version, in
// any order; changing, adding, removing or renaming a file gives a new one.
// Every attempt records it, so an answer can be traced to the content it was
// given with.

import { createHash } from "node:crypto";

export type ContentFile = {
  /** The file's path inside the unit's folder, with "/" between folders. */
  path: string;
  bytes: Uint8Array;
};

export const CONTENT_VERSION_LENGTH = 16;

export function contentVersion(files: readonly ContentFile[]): string {
  const hash = createHash("sha256");
  const sorted = [...files].sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
  );
  for (const { path, bytes } of sorted) {
    // The path and length come first, so no two lists of files can run
    // together into the same bytes.
    hash.update(`${path}\0${bytes.length}\0`);
    hash.update(bytes);
  }
  return hash.digest("hex").slice(0, CONTENT_VERSION_LENGTH);
}
