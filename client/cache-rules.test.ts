import { describe, expect, it } from "vitest";

import { mayBeCached } from "./cache-rules";

describe("mayBeCached", () => {
  it.each([
    "/practice",
    "/_next/static/chunks/0a1b2c3d.js",
    "/_next/static/chunks/0a1b2c3d.css",
    "/_next/static/media/1f5d786b20a99255-s.woff2",
    "/manifest.webmanifest",
    "/icons/icon-192.png",
  ])("keeps %s, which the practice app needs", (path) => {
    expect(mayBeCached(path)).toBe(true);
  });

  it.each([
    // Pages whose content depends on who is signed in.
    "/sign-in",
    "/teacher",
    "/",
    // The server's answers must never come from the phone's cache.
    "/api/sync",
    // Only the one page of the practice app, exactly.
    "/practice/other",
    "/practiced",
    "/practice.html",
    // Next.js files that aren't static.
    "/_next/data/build/practice.json",
    "/_next/image",
  ])("refuses %s", (path) => {
    expect(mayBeCached(path)).toBe(false);
  });
});
