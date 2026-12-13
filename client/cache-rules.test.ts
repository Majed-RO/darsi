import { describe, expect, it } from "vitest";

import {
  holdsClerkCode,
  mayBeCached,
  precacheListProblems,
} from "./cache-rules";

describe("holdsClerkCode", () => {
  it("finds Clerk's bundled code by its packages' names", () => {
    expect(holdsClerkCode('n({packageName:"@clerk/nextjs"})')).toBe(true);
    expect(holdsClerkCode("from '@clerk/shared/react'")).toBe(true);
  });

  it("passes other code", () => {
    expect(holdsClerkCode("export const practice = () => {};")).toBe(false);
  });
});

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

describe("precacheListProblems", () => {
  const complete = [
    "/practice",
    "/manifest.webmanifest",
    "/_next/static/chunks/0a1b2c3d.js",
    "/icons/icon-192.png",
  ];

  it("finds nothing wrong with a complete list", () => {
    expect(precacheListProblems(complete)).toEqual([]);
  });

  it("reports a page the practice app needs that is missing", () => {
    // As on a build whose generated pages are written somewhere else.
    expect(
      precacheListProblems(complete.filter((path) => path !== "/practice")),
    ).toEqual(["missing: /practice"]);
  });

  it("reports a list without Next.js's static files", () => {
    expect(
      precacheListProblems(["/practice", "/manifest.webmanifest"]),
    ).toEqual(["missing: /_next/static/…"]);
  });

  it("reports paths that may not be cached", () => {
    expect(
      precacheListProblems([...complete, "/sign-in", "/api/sync"]),
    ).toEqual(["may not be cached: /sign-in", "may not be cached: /api/sync"]);
  });
});
