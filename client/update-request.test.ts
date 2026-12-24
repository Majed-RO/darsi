import { describe, expect, it } from "vitest";

import {
  isOpenElsewhere,
  isUpdateRequest,
  UPDATE_REQUEST,
} from "./update-request";

const page = (id: string, path: string) => ({
  id,
  url: `https://darsi.example.test${path}`,
});

describe("isOpenElsewhere", () => {
  it("is about other practice pages, on any screen", () => {
    const asking = page("asking", "/practice");
    expect(isOpenElsewhere([asking], "asking")).toBe(false);
    for (const path of ["/practice", "/practice#guide", "/practice?skill=a"]) {
      expect(isOpenElsewhere([asking, page("b", path)], "asking")).toBe(true);
    }
  });

  it("leaves out the pages that never use the phone's copy", () => {
    const others = ["/", "/sign-in?switch", "/teacher", "/practice-not"];
    expect(
      isOpenElsewhere(
        others.map((path) => page(path, path)),
        "asking",
      ),
    ).toBe(false);
  });
});

describe("isUpdateRequest", () => {
  it("knows its own message from any other", () => {
    expect(isUpdateRequest(structuredClone(UPDATE_REQUEST))).toBe(true);
    for (const other of [undefined, null, "use-update", {}, { type: "x" }]) {
      expect(isUpdateRequest(other)).toBe(false);
    }
  });
});
