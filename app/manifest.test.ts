import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import manifest from "./manifest";

describe("the web app manifest", () => {
  const m = manifest();

  it("describes an Arabic, right-to-left app that opens on the practice app", () => {
    expect(m).toMatchObject({
      lang: "ar",
      dir: "rtl",
      start_url: "/practice",
      display: "standalone",
    });
  });

  it("has the 192 and 512 pixel icons that installing needs", () => {
    const sizes = m.icons?.map((icon) => icon.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
  });

  it.each(manifest().icons ?? [])("has the file for $src", ({ src }) => {
    expect(existsSync(new URL(`../public${src}`, import.meta.url))).toBe(true);
  });
});
