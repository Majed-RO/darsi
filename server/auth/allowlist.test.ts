import { describe, expect, it } from "vitest";

import { isOnAllowlist, normalizeEmail } from "./allowlist";

const allowlist = ["teacher@example.com", "second@example.com"];

describe("normalizeEmail", () => {
  it("lowercases and trims", () => {
    expect(normalizeEmail("  Teacher@Example.COM ")).toBe(
      "teacher@example.com",
    );
  });
});

describe("isOnAllowlist", () => {
  it("accepts an email on the list, whatever its case", () => {
    expect(isOnAllowlist("teacher@example.com", allowlist)).toBe(true);
    expect(isOnAllowlist("Second@Example.com", allowlist)).toBe(true);
  });

  it("refuses an email that isn't on the list", () => {
    expect(isOnAllowlist("someone@example.com", allowlist)).toBe(false);
  });

  it("refuses near misses: another domain, or a plus address", () => {
    expect(isOnAllowlist("teacher@example.org", allowlist)).toBe(false);
    expect(isOnAllowlist("teacher+x@example.com", allowlist)).toBe(false);
  });

  it("refuses everyone when the list is empty", () => {
    expect(isOnAllowlist("teacher@example.com", [])).toBe(false);
  });
});
