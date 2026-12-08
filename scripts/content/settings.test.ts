import { describe, expect, it } from "vitest";

import { contentSettings, SAMPLE_CONTENT_DIR } from "./settings.ts";

const everything = () => true;
const nothing = () => false;
const real = "private/content";

describe("contentSettings", () => {
  it("uses the sample, with drafts, when nothing is set", () => {
    expect(contentSettings({}, everything)).toEqual({
      root: SAMPLE_CONTENT_DIR,
      includeDrafts: true,
    });
  });

  it("uses CONTENT_DIR when it's set", () => {
    expect(contentSettings({ CONTENT_DIR: real }, everything)).toEqual({
      root: real,
      includeDrafts: true,
    });
  });

  it("uses the sample, with drafts, when asked, whatever CONTENT_DIR says", () => {
    expect(
      contentSettings({ CONTENT_DIR: real }, everything, { sample: true }),
    ).toEqual({ root: SAMPLE_CONTENT_DIR, includeDrafts: true });
  });

  it("builds drafts in previews", () => {
    expect(
      contentSettings({ CONTENT_DIR: real, VERCEL_ENV: "preview" }, everything),
    ).toEqual({ root: real, includeDrafts: true });
  });

  it("leaves drafts out in production", () => {
    expect(
      contentSettings(
        { CONTENT_DIR: real, VERCEL_ENV: "production" },
        everything,
      ),
    ).toEqual({ root: real, includeDrafts: false });
  });

  it.each([undefined, "", "  "])(
    "fails in production without CONTENT_DIR (%j)",
    (CONTENT_DIR) => {
      expect(() =>
        contentSettings({ CONTENT_DIR, VERCEL_ENV: "production" }, everything),
      ).toThrow(/production build needs CONTENT_DIR/);
    },
  );

  it("fails in production when the content wasn't fetched", () => {
    expect(() =>
      contentSettings({ CONTENT_DIR: real, VERCEL_ENV: "production" }, nothing),
    ).toThrow(`CONTENT_DIR names ${real}, which doesn't exist.`);
  });

  it("falls back to the sample in a preview whose content wasn't fetched, and says so", () => {
    expect(
      contentSettings({ CONTENT_DIR: real, VERCEL_ENV: "preview" }, nothing),
    ).toEqual({
      root: SAMPLE_CONTENT_DIR,
      includeDrafts: true,
      notice: `CONTENT_DIR (${real}) wasn't fetched, so this preview uses the sample content.`,
    });
  });

  it("fails locally when CONTENT_DIR names a missing folder", () => {
    expect(() => contentSettings({ CONTENT_DIR: real }, nothing)).toThrow(
      /doesn't exist/,
    );
  });
});
