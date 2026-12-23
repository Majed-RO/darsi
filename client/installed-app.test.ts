import { afterEach, describe, expect, it, vi } from "vitest";

import { isInstalledApp } from "./installed-app";

/** A browser that shows the page this way, and says so in these ways. */
function browser(standalone: boolean, navigator: object = {}) {
  vi.stubGlobal("window", {
    matchMedia: (query: string) => ({
      matches: standalone && query === "(display-mode: standalone)",
    }),
  });
  vi.stubGlobal("navigator", navigator);
}

afterEach(() => vi.unstubAllGlobals());

describe("isInstalledApp", () => {
  it("is false in a browser's tab", () => {
    browser(false);
    expect(isInstalledApp()).toBe(false);
    browser(false, { standalone: false });
    expect(isInstalledApp()).toBe(false);
  });

  it("is true in the app opened from the home screen", () => {
    browser(true);
    expect(isInstalledApp()).toBe(true);
  });

  it("is true on an iPhone that only says so its own way", () => {
    browser(false, { standalone: true });
    expect(isInstalledApp()).toBe(true);
  });
});
