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
