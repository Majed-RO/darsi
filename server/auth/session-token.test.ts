import { describe, expect, it } from "vitest";

import { hashSessionToken, newSessionToken } from "./session-token";

describe("newSessionToken", () => {
  it("is 32 random bytes in base64url, safe in a cookie", () => {
    const token = newSessionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
  });

  it("is new each time", () => {
    const tokens = new Set(Array.from({ length: 100 }, newSessionToken));
    expect(tokens.size).toBe(100);
  });
});

describe("hashSessionToken", () => {
  it("is the token's SHA-256 in hex", () => {
    // SHA-256 of "abc", from the standard's test vectors.
    expect(hashSessionToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("gives the same hash for the same token, and a different one otherwise", () => {
    const token = newSessionToken();
    expect(hashSessionToken(token)).toBe(hashSessionToken(token));
    expect(hashSessionToken(token)).not.toBe(
      hashSessionToken(newSessionToken()),
    );
  });
});
