import { afterEach, describe, expect, it, vi } from "vitest";

import { isInstalledApp, mobileSystem } from "./installed-app";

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

describe("mobileSystem", () => {
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15";

  it.each([
    ["Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0.0.0", 5, "android"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)", 5, "ios"],
    [MAC, 5, "ios"],
    [MAC, 0, undefined],
    ["Mozilla/5.0 (X11; Linux x86_64) Chrome/143.0.0.0", 0, undefined],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143", 10, undefined],
  ])("tells %s with %i touch points", (userAgent, maxTouchPoints, system) => {
    browser(false, { userAgent, maxTouchPoints });
    expect(mobileSystem()).toBe(system);
  });
});
