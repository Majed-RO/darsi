/**
 * Whether Darsi was opened from its icon on the home screen, as an app,
 * rather than in a browser's tab. For what only a page on the screen asks: it
 * needs the browser.
 */
export function isInstalledApp(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // Safari on an iPhone, in versions that don't know the query above.
    ("standalone" in navigator && navigator.standalone === true)
  );
}

/**
 * The kind of phone or tablet Darsi is open on, for how to add it to the home
 * screen, which differs between the two. Undefined on a computer, and on
 * anything else.
 */
export function mobileSystem(): "android" | "ios" | undefined {
  const { userAgent, maxTouchPoints } = navigator;
  if (/Android/.test(userAgent)) return "android";
  if (/iPhone|iPad|iPod/.test(userAgent)) return "ios";
  // An iPad calls itself a Mac, but no Mac has a touch screen.
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return "ios";
  return undefined;
}
