import { describe, expect, it } from "vitest";

import { hashPin, verifyPin } from "./pin-hash";

describe("hashPin and verifyPin", () => {
  it("accepts the PIN a hash was made from", async () => {
    expect(await verifyPin("0427", await hashPin("0427"))).toBe(true);
  });

  it("refuses any other PIN", async () => {
    const hash = await hashPin("0427");
    for (const other of ["0428", "427", "04270", "", "٠٤٢٧"]) {
      expect(await verifyPin(other, hash)).toBe(false);
    }
  });

  it("never stores the PIN, and salts each hash", async () => {
    const first = await hashPin("0427");
    const second = await hashPin("0427");

    expect(first).not.toContain("0427");
    expect(first).not.toBe(second);
    expect(first).toMatch(/^scrypt\$16384\$8\$1\$[^$]+\$[^$]+$/);
  });

  it.each([
    ["", "nothing"],
    ["not-a-real-pin-hash", "a placeholder"],
    ["bcrypt$16384$8$1$c2FsdA==$a2V5", "another algorithm"],
    ["scrypt$x$8$1$c2FsdA==$a2V5", "a cost that isn't a number"],
    ["scrypt$16384$8$1$$a2V5", "no salt"],
    ["scrypt$16384$8$1$c2FsdA==$a2V5$more", "an extra part"],
  ])("throws on %j (%s), which isn't a PIN hash", async (stored) => {
    await expect(verifyPin("0427", stored)).rejects.toThrow("Not a PIN hash");
  });
});
