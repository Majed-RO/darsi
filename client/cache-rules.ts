// What the service worker may keep on the phone (ADR 013): the practice app
// and the files it needs, nothing else. The sign-in and teacher pages are
// never kept, because they must always come fresh from the server, and
// neither is the API. The build fails if the service worker's list holds
// anything else (serwist.config.ts), and an end-to-end test checks the phone.
const ALLOWED = [
  // The practice app's one page.
  /^\/practice$/,
  // Next.js's JavaScript, CSS and fonts. Their names change with their content.
  /^\/_next\/static\//,
  // The web app manifest and its icons.
  /^\/manifest\.webmanifest$/,
  /^\/icons\//,
];

/** Whether a path (such as "/practice") may be cached on the phone. */
export function mayBeCached(path: string): boolean {
  return ALLOWED.some((pattern) => pattern.test(path));
}
