import { describe, expect, it } from "vitest";

import { fromContentValue, toContentValue } from "./class-forms";

describe("content choice values", () => {
  it("read back what they were made from", () => {
    const value = toContentValue({
      curriculum: "palestine",
      subject: "math",
      grade: 7,
    });

    expect(value).toBe("palestine/math/7");
    expect(fromContentValue(value)).toEqual({
      contentCurriculum: "palestine",
      contentSubject: "math",
      contentGrade: 7,
    });
    expect(fromContentValue("palestine/math/12")).toEqual({
      contentCurriculum: "palestine",
      contentSubject: "math",
      contentGrade: 12,
    });
  });

  it.each([
    "",
    "math/7",
    "palestine/math",
    "palestine/math/",
    "/math/7",
    "palestine//7",
    "palestine/math/seven",
    "palestine/math/7/x",
    "palestine/math/123",
    "palestine/math/٧",
  ])("reject %j", (value) => {
    expect(fromContentValue(value)).toBeUndefined();
  });
});
