// Which content root a build uses, and whether drafts are built (ADR 007).
//
// CONTENT_DIR names the content root; without it, the public sample is used.
// A production deployment must name the real content: a build that fell back
// to the sample would ship the demo to students, so it fails instead. Only
// production leaves draft units out; previews and local runs show them, so
// they can be tried before they're published.

export const SAMPLE_CONTENT_DIR = "content-sample";

export type ContentSettings = { root: string; includeDrafts: boolean };

/** The environment variables it reads, from `process.env`. */
export type Environment = {
  [name: string]: string | undefined;
  CONTENT_DIR?: string;
  /** Set by Vercel: "production", "preview" or "development". */
  VERCEL_ENV?: string;
};

export function contentSettings(env: Environment): ContentSettings {
  const production = env.VERCEL_ENV === "production";
  const root = env.CONTENT_DIR?.trim();
  if (production && !root) {
    throw new Error(
      "A production build needs CONTENT_DIR: without it, the sample content would be deployed.",
    );
  }
  return { root: root || SAMPLE_CONTENT_DIR, includeDrafts: !production };
}
