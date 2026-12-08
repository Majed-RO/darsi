import { describe, expect, it } from "vitest";

import { contentSettings, SAMPLE_CONTENT_DIR } from "./settings.ts";

describe("contentSettings", () => {
  it("uses the sample, with drafts, when nothing is set", () => {
    expect(contentSettings({})).toEqual({
      root: SAMPLE_CONTENT_DIR,
      includeDrafts: true,
    });
  });

  it("uses CONTENT_DIR when it's set", () => {
    expect(contentSettings({ CONTENT_DIR: "private/content" })).toEqual({
      root: "private/content",
      includeDrafts: true,
    });
  });

  it("builds drafts in previews", () => {
    expect(
      contentSettings({
        CONTENT_DIR: "private/content",
        VERCEL_ENV: "preview",
      }),
    ).toEqual({ root: "private/content", includeDrafts: true });
  });

  it("leaves drafts out in production", () => {
    expect(
      contentSettings({
        CONTENT_DIR: "private/content",
        VERCEL_ENV: "production",
      }),
    ).toEqual({ root: "private/content", includeDrafts: false });
  });

  it.each([undefined, "", "  "])(
    "fails in production without CONTENT_DIR (%j)",
    (CONTENT_DIR) => {
      expect(() =>
        contentSettings({ CONTENT_DIR, VERCEL_ENV: "production" }),
      ).toThrow(/production build needs CONTENT_DIR/);
    },
  );
});
