import { describe, expect, it } from "vitest";

import { hashPinForLock, verifyPinForLock } from "./pin-lock-hash";

describe("the app lock's PIN hash", () => {
  it("names its algorithm and cost, with a salt and a 256-bit hash", async () => {
    const stored = await hashPinForLock("2580");

    const [algorithm, iterations, salt, key] = stored.split("$");
    expect(algorithm).toBe("pbkdf2-sha256");
    expect(Number(iterations)).toBeGreaterThanOrEqual(100_000);
    expect(atob(salt!)).toHaveLength(16);
    expect(atob(key!)).toHaveLength(32);
    expect(stored).not.toContain("2580");
  });

  it("matches the PIN it was made from, and no other", async () => {
    const stored = await hashPinForLock("2580");

    expect(await verifyPinForLock("2580", stored)).toBe(true);
    expect(await verifyPinForLock("2581", stored)).toBe(false);
    expect(await verifyPinForLock("", stored)).toBe(false);
  });

  it("gives the same PIN a different hash each time", async () => {
    expect(await hashPinForLock("2580")).not.toBe(await hashPinForLock("2580"));
  });

  it("reads the cost from the stored hash, so it can change later", async () => {
    const stored = await hashPinForLock("2580");
    const [, , salt] = stored.split("$");
    // The same salt with another cost gives another hash.
    const cheaper = `pbkdf2-sha256$1000$${salt}$${stored.split("$")[3]}`;

    expect(await verifyPinForLock("2580", cheaper)).toBe(false);
  });

  it.each([
    "",
    "scrypt$16384$8$1$c2FsdA==$a2V5",
    "pbkdf2-sha256$0$c2FsdA==$a2V5",
    "pbkdf2-sha256$abc$c2FsdA==$a2V5",
    "pbkdf2-sha256$1000$$a2V5",
    "pbkdf2-sha256$1000$c2FsdA==$a2V5$extra",
  ])("refuses %j, which isn't an app lock hash", async (stored) => {
    await expect(verifyPinForLock("2580", stored)).rejects.toThrow(
      "Not an app lock hash",
    );
  });
});
