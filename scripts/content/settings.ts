// Which content root a build uses, and whether drafts are built (ADR 007).
//
// CONTENT_DIR names the content root; without it, the public sample is used.
// A production deployment must use the real content: a build that fell back
// to the sample would ship the demo to students, so it fails instead. A
// preview whose content wasn't fetched falls back to the sample, and says so.
// Only production leaves draft units out; previews and local runs show them,
// so they can be tried before they're published. The unit and integration
// tests ask for the sample (`pnpm content:build --test`), whatever
// CONTENT_DIR says, since they check the sample's subjects.

export const SAMPLE_CONTENT_DIR = "content-sample";

export type ContentSettings = {
  root: string;
  includeDrafts: boolean;
  /** Something the build should print, such as a fallback to the sample. */
  notice?: string;
};

/** The environment variables it reads, from `process.env`. */
export type Environment = {
  [name: string]: string | undefined;
  CONTENT_DIR?: string;
  /** Set by Vercel: "production", "preview" or "development". */
  VERCEL_ENV?: string;
};

export function contentSettings(
  env: Environment,
  exists: (path: string) => boolean,
  options: { sample?: boolean } = {},
): ContentSettings {
  if (options.sample) return { root: SAMPLE_CONTENT_DIR, includeDrafts: true };
  const production = env.VERCEL_ENV === "production";
  const includeDrafts = !production;
  const root = env.CONTENT_DIR?.trim();

  if (!root) {
    if (production) {
      throw new Error(
        "A production build needs CONTENT_DIR: without it, the sample content would be deployed.",
      );
    }
    return { root: SAMPLE_CONTENT_DIR, includeDrafts };
  }
  if (exists(root)) return { root, includeDrafts };

  if (env.VERCEL_ENV === "preview") {
    return {
      root: SAMPLE_CONTENT_DIR,
      includeDrafts,
      notice: `CONTENT_DIR (${root}) wasn't fetched, so this preview uses the sample content.`,
    };
  }
  throw new Error(`CONTENT_DIR names ${root}, which doesn't exist.`);
}
