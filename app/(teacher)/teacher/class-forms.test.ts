import { describe, expect, it } from "vitest";

import { fromContentValue, toContentValue } from "./class-forms";

describe("content choice values", () => {
  it("read back what they were made from", () => {
    const value = toContentValue({ subject: "math", grade: 7 });

    expect(value).toBe("math/7");
    expect(fromContentValue(value)).toEqual({
      contentSubject: "math",
      contentGrade: 7,
    });
    expect(fromContentValue("math/12")).toEqual({
      contentSubject: "math",
      contentGrade: 12,
    });
  });

  it.each([
    "",
    "math",
    "math/",
    "/7",
    "math/seven",
    "math/7/x",
    "math/123",
    "math/٧",
  ])("reject %j", (value) => {
    expect(fromContentValue(value)).toBeUndefined();
  });
});
