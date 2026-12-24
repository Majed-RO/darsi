import { createHash } from "node:crypto";

/** As many characters as GitHub shows of a commit. */
const LENGTH = 7;

/**
 * This build's name, shown on the page about Darsi: the code's commit, where
 * the build knows it (on Vercel), then a hash of the content, since a new
 * deployment can bring new lessons with the same code: "5b22746-1ef5f65".
 */
export function appVersion(
  commit: string | undefined,
  content: unknown,
): string {
  const contentHash = createHash("sha256")
    .update(JSON.stringify(content))
    .digest("hex");
  return [commit, contentHash]
    .filter((part) => part !== undefined)
    .map((part) => part.slice(0, LENGTH))
    .join("-");
}
