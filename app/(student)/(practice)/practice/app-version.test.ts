import { describe, expect, it } from "vitest";

import { appVersion } from "./app-version";

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

describe("appVersion", () => {
  it("names the commit, then the content", () => {
    expect(appVersion(COMMIT, ["a"])).toMatch(/^0123456-[0-9a-f]{7}$/);
  });

  it("names the content alone where the commit isn't known", () => {
    expect(appVersion(undefined, ["a"])).toMatch(/^[0-9a-f]{7}$/);
  });

  it("changes with the content, and only then", () => {
    expect(appVersion(COMMIT, ["a"])).toBe(appVersion(COMMIT, ["a"]));
    expect(appVersion(COMMIT, ["a"])).not.toBe(appVersion(COMMIT, ["b"]));
  });
});
