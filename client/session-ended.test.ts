import { describe, expect, it } from "vitest";

import { parseSignInCode } from "@/domain/sign-in-code";

import { endedInHash, sessionEndedAddress } from "./session-ended";

describe("the ended session's address", () => {
  it("names the student after '#', and gives them back", () => {
    const address = sessionEndedAddress("/sign-in?switch", "cm4x9k2p0000");
    expect(address).toBe("/sign-in?switch#ended=cm4x9k2p0000");
    expect(endedInHash(new URL(address, "https://darsi.test").hash)).toBe(
      "cm4x9k2p0000",
    );
  });

  it("names nobody in the student's own switch, or a broken address", () => {
    for (const hash of ["", "#", "#48291735", "#ended=", "#ended=%"]) {
      expect(endedInHash(hash)).toBeUndefined();
    }
  });

  it("is never read as a sign-in code, even when the ID's digits would make one", () => {
    const hash = new URL(
      sessionEndedAddress("/sign-in?switch", "12345678"),
      "https://darsi.test",
    ).hash;
    expect(parseSignInCode(decodeURIComponent(hash.slice(1)))).toBeUndefined();
    expect(endedInHash(hash)).toBe("12345678");
  });
});
