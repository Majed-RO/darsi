import { describe, expect, it } from "vitest";

import { findEntry } from "./library";

describe("findEntry", () => {
  const libraries = [
    {
      curriculum: "palestine",
      subject: "math",
      entries: [{ id: "added-instead", title: "يجمع بدل أن يضرب" }],
    },
  ];

  it("finds an entry in its own subject's library only", () => {
    const math = { curriculum: "palestine", subject: "math" };
    expect(findEntry(libraries, math, "added-instead")?.title).toBe(
      "يجمع بدل أن يضرب",
    );
    expect(findEntry(libraries, math, "unknown")).toBeUndefined();
    expect(
      findEntry(
        libraries,
        { curriculum: "palestine", subject: "science" },
        "added-instead",
      ),
    ).toBeUndefined();
    expect(
      findEntry(
        libraries,
        { curriculum: "sample", subject: "math" },
        "added-instead",
      ),
    ).toBeUndefined();
  });
});
