import { describe, expect, it } from "vitest";

import { GRADE_COUNT, gradeName } from "./grades";

describe("gradeName", () => {
  it("names the twelve grades, from the first to the twelfth", () => {
    expect(GRADE_COUNT).toBe(12);
    expect(gradeName(1)).toBe("الصف الأول");
    expect(gradeName(7)).toBe("الصف السابع");
    expect(gradeName(12)).toBe("الصف الثاني عشر");
  });

  it("gives every grade its own name", () => {
    const names = Array.from({ length: GRADE_COUNT }, (_, i) =>
      gradeName(i + 1),
    );
    expect(new Set(names).size).toBe(GRADE_COUNT);
  });

  it.each([0, 13, -1, 7.5, Number.NaN])("refuses grade %d", (grade) => {
    expect(() => gradeName(grade)).toThrow(RangeError);
  });
});
