// What the service worker may keep on the phone (ADR 013): the practice app
// and the files it needs, nothing else. The sign-in and teacher pages are
// never kept, because they must always come fresh from the server, and
// neither is the API. The build fails if the service worker's list holds
// anything else, or misses what the practice app needs (serwist.config.ts),
// and an end-to-end test checks the phone.
const ALLOWED = [
  // The practice app's one page.
  /^\/practice$/,
  // Next.js's JavaScript, CSS and fonts. Their names change with their content.
  // The build keeps only those the practice page loads
  // (scripts/offline/practice-files.ts).
  /^\/_next\/static\//,
  // The web app manifest and its icons.
  /^\/manifest\.webmanifest$/,
  /^\/icons\//,
];

/** Whether a path (such as "/practice") may be cached on the phone. */
export function mayBeCached(path: string): boolean {
  return ALLOWED.some((pattern) => pattern.test(path));
}

// Without these, the practice app doesn't open offline.
const REQUIRED = ["/practice", "/manifest.webmanifest"];

/**
 * Whether a file's text holds Clerk's code, which signs teachers in and has
 * no place on a student's phone. Clerk's bundled code names its packages
 * (`@clerk/nextjs`, `@clerk/shared`…).
 */
export function holdsClerkCode(text: string): boolean {
  return text.includes("@clerk/");
}

/**
 * What's wrong with a service worker's list of paths to keep: paths it may
 * not keep, and paths the practice app needs that are missing. Empty when the
 * list is right.
 */
export function precacheListProblems(paths: readonly string[]): string[] {
  const missing = REQUIRED.filter((path) => !paths.includes(path));
  if (!paths.some((path) => path.startsWith("/_next/static/"))) {
    missing.push("/_next/static/…");
  }
  const refused = paths.filter((path) => !mayBeCached(path));
  return [
    ...missing.map((path) => `missing: ${path}`),
    ...refused.map((path) => `may not be cached: ${path}`),
  ];
}
