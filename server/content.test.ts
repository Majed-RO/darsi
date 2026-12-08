import { describe, expect, it } from "vitest";

import { AVAILABLE_CONTENT, findContent } from "./content";

// These tests run on the sample content (content-sample/), which the unit
// tests' `pnpm content:build` writes when CONTENT_DIR isn't set.

describe("AVAILABLE_CONTENT", () => {
  it("lists the content root's subjects and grades, with their titles", () => {
    expect(AVAILABLE_CONTENT).toEqual([
      {
        curriculum: "palestine",
        subject: "math",
        grade: 7,
        title: "الرياضيات",
      },
    ]);
  });
});

describe("findContent", () => {
  const math7 = {
    contentCurriculum: "palestine",
    contentSubject: "math",
    contentGrade: 7,
  };

  it("finds the content a subject points to", () => {
    expect(findContent(math7)).toEqual(AVAILABLE_CONTENT[0]);
  });

  it.each([
    { ...math7, contentCurriculum: "egypt" },
    { ...math7, contentSubject: "science" },
    { ...math7, contentGrade: 8 },
  ])("finds nothing for content that isn't there: %o", (content) => {
    expect(findContent(content)).toBeUndefined();
  });
});
