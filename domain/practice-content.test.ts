import { describe, expect, it } from "vitest";

import type { Catalog, UnitBundle } from "./content";
import { findSkill, practiceSubjects, subjectsOf } from "./practice-content";

const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };
const SCIENCE_7 = { ...MATH_7, subject: "science" };
const MATH_8 = { ...MATH_7, grade: 8 };

function bundle(place: typeof MATH_7, unit: string): UnitBundle {
  return {
    ...place,
    unit,
    title: unit,
    published: true,
    contentVersion: "0123456789abcdef",
    skills: [
      {
        id: "skill",
        title: "مهارة",
        kind: "core",
        prerequisites: [],
        lesson: {
          objective: [{ type: "text", text: "هدف" }],
          body: [
            { type: "paragraph", children: [{ type: "text", text: "شرح" }] },
          ],
          check: {
            question: [{ type: "text", text: "سؤال" }],
            answer: [{ type: "math", tokens: [{ type: "number", value: 5 }] }],
          },
        },
      },
    ],
  };
}

const CATALOG: Catalog = {
  subjects: [
    {
      ...MATH_7,
      title: "الرياضيات",
      units: [
        { unit: "second", title: "second", published: true },
        { unit: "first", title: "first", published: true },
      ],
    },
    { ...MATH_8, title: "الرياضيات", units: [] },
    { ...SCIENCE_7, title: "العلوم", units: [] },
  ],
};

const BUNDLES = [bundle(MATH_7, "first"), bundle(MATH_7, "second")];

describe("practiceSubjects", () => {
  it("gives each subject and grade its units, in the catalog's order", () => {
    const subjects = practiceSubjects(CATALOG, BUNDLES);

    expect(subjects.map(({ place, title }) => ({ place, title }))).toEqual([
      { place: MATH_7, title: "الرياضيات" },
      { place: MATH_8, title: "الرياضيات" },
      { place: SCIENCE_7, title: "العلوم" },
    ]);
    expect(subjects[0]?.units.map(({ unit }) => unit)).toEqual([
      "second",
      "first",
    ]);
    expect(subjects[1]?.units).toEqual([]);
  });

  it("never takes a unit of the same name from another grade", () => {
    expect(() =>
      practiceSubjects(CATALOG, [bundle(MATH_8, "first"), BUNDLES[1]!]),
    ).toThrow('The unit "first" wasn\'t built');
  });
});

describe("subjectsOf", () => {
  const all = practiceSubjects(CATALOG, BUNDLES);

  it("gives the student's subjects in their class's order", () => {
    expect(
      subjectsOf(all, [SCIENCE_7, MATH_7]).map(({ place }) => place),
    ).toEqual([SCIENCE_7, MATH_7]);
  });

  it("leaves out content this build doesn't have, and repeats", () => {
    const history = { ...MATH_7, subject: "history" };
    expect(
      subjectsOf(all, [history, MATH_7, MATH_7]).map(({ place }) => place),
    ).toEqual([MATH_7]);
    expect(subjectsOf(all, [])).toEqual([]);
  });
});

describe("findSkill", () => {
  const [math] = practiceSubjects(CATALOG, BUNDLES);

  it("finds a skill with its unit", () => {
    expect(findSkill(math!, "first", "skill")).toMatchObject({
      unit: { unit: "first" },
      skill: { id: "skill" },
    });
  });

  it("finds nothing for an unknown unit or skill", () => {
    expect(findSkill(math!, "missing", "skill")).toBeUndefined();
    expect(findSkill(math!, "first", "missing")).toBeUndefined();
  });
});
