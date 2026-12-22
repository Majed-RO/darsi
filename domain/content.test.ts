import { describe, expect, it } from "vitest";

import {
  blockSchema,
  catalogSchema,
  gradeFromFolder,
  ID_MAX_LENGTH,
  idSchema,
  lessonFrontMatterSchema,
  lessonSchema,
  mathTokenSchema,
  MAX_DIAGNOSTIC_SKILLS,
  subjectFileSchema,
  type UnitBundle,
  unitBundleSchema,
  unitFileSchema,
} from "./content";

const valid =
  (schema: { safeParse: (v: unknown) => { success: boolean } }) =>
  (value: unknown) =>
    schema.safeParse(value).success;

describe("gradeFromFolder", () => {
  it("reads grades 1 to 12", () => {
    expect(gradeFromFolder("grade-1")).toBe(1);
    expect(gradeFromFolder("grade-7")).toBe(7);
    expect(gradeFromFolder("grade-12")).toBe(12);
  });

  it.each(["grade-0", "grade-13", "grade-07", "grade7", "Grade-7", "7", ""])(
    "refuses %j",
    (folder) => {
      expect(gradeFromFolder(folder)).toBeUndefined();
    },
  );
});

describe("idSchema", () => {
  const isId = valid(idSchema);

  it.each(["math", "order-of-operations", "grade-7", "a1"])(
    "accepts %j",
    (id) => {
      expect(isId(id)).toBe(true);
    },
  );

  it.each(["", "Math", "order_of", "a--b", "-a", "a-", "a b", "رياضيات"])(
    "refuses %j",
    (id) => {
      expect(isId(id)).toBe(false);
    },
  );

  it("refuses an ID longer than the limit", () => {
    expect(isId("a".repeat(ID_MAX_LENGTH))).toBe(true);
    expect(isId("a".repeat(ID_MAX_LENGTH + 1))).toBe(false);
  });
});

describe("subjectFileSchema", () => {
  it("needs a title that isn't blank", () => {
    expect(subjectFileSchema.parse({ title: " الرياضيات " })).toEqual({
      title: "الرياضيات",
    });
    expect(valid(subjectFileSchema)({ title: "  " })).toBe(false);
    expect(valid(subjectFileSchema)({})).toBe(false);
  });
});

describe("unitFileSchema", () => {
  const unit = {
    title: "وحدة",
    published: false,
    skills: [
      { id: "add", title: "الجمع", kind: "prerequisite" },
      { id: "order", title: "الترتيب", kind: "core", prerequisites: ["add"] },
    ],
  };

  it("accepts a unit, with no prerequisites meaning none", () => {
    expect(unitFileSchema.parse(unit).skills[0]?.prerequisites).toEqual([]);
  });

  it("refuses a misspelt field, so a typo doesn't go unnoticed", () => {
    const { published, ...rest } = unit;
    expect(valid(unitFileSchema)({ ...rest, publised: published })).toBe(false);
    expect(
      valid(unitFileSchema)({
        ...unit,
        skills: [{ ...unit.skills[0], prerequisite: [] }],
      }),
    ).toBe(false);
  });

  it("lists the skills its diagnostic tests first, none meaning no diagnostic", () => {
    expect(unitFileSchema.parse(unit).diagnostic).toEqual([]);
    expect(
      unitFileSchema.parse({ ...unit, diagnostic: ["order"] }).diagnostic,
    ).toEqual(["order"]);
  });

  it("refuses more skills than a diagnostic tests", () => {
    const listing = (length: number) => ({
      ...unit,
      diagnostic: Array.from({ length }, (_, i) => `skill-${i}`),
    });
    expect(valid(unitFileSchema)(listing(MAX_DIAGNOSTIC_SKILLS))).toBe(true);
    expect(valid(unitFileSchema)(listing(MAX_DIAGNOSTIC_SKILLS + 1))).toBe(
      false,
    );
  });

  it("needs at least one skill", () => {
    expect(valid(unitFileSchema)({ ...unit, skills: [] })).toBe(false);
  });

  it("refuses an unknown kind of skill", () => {
    expect(
      valid(unitFileSchema)({
        ...unit,
        skills: [{ id: "add", title: "الجمع", kind: "review" }],
      }),
    ).toBe(false);
  });

  it("refuses a skill ID that can't be a folder's name", () => {
    expect(
      valid(unitFileSchema)({
        ...unit,
        skills: [{ id: "Add", title: "الجمع", kind: "core" }],
      }),
    ).toBe(false);
  });
});

describe("lessonFrontMatterSchema", () => {
  const frontMatter = {
    reviewed: true,
    objective: "هدف",
    check: { question: "سؤال", answer: "جواب" },
  };

  it("accepts a lesson's front matter", () => {
    expect(lessonFrontMatterSchema.parse(frontMatter)).toEqual(frontMatter);
  });

  it("needs the review state to be said, not assumed", () => {
    const { objective, check } = frontMatter;
    expect(valid(lessonFrontMatterSchema)({ objective, check })).toBe(false);
    expect(
      valid(lessonFrontMatterSchema)({ ...frontMatter, reviewed: "yes" }),
    ).toBe(false);
  });

  it("needs the quick check's question and answer", () => {
    expect(
      valid(lessonFrontMatterSchema)({
        ...frontMatter,
        check: { question: "سؤال" },
      }),
    ).toBe(false);
  });
});

describe("compiled lessons", () => {
  const text = { type: "text", text: "نص" };

  it("allows whole numbers only in expressions", () => {
    const isToken = valid(mathTokenSchema);
    expect(isToken({ type: "number", value: -5 })).toBe(true);
    expect(isToken({ type: "number", value: 2.5 })).toBe(false);
    expect(isToken({ type: "operator", operator: "×" })).toBe(true);
    expect(isToken({ type: "operator", operator: "*" })).toBe(false);
    expect(isToken({ type: "bracket", bracket: "[" })).toBe(false);
  });

  it("wants every bar to say which side it is", () => {
    const isToken = valid(mathTokenSchema);
    expect(isToken({ type: "bar", side: "open" })).toBe(true);
    expect(isToken({ type: "bar", side: "close" })).toBe(true);
    expect(isToken({ type: "bar" })).toBe(false);
  });

  it("allows bold text and math, but not bold inside bold", () => {
    const isBlock = valid(blockSchema);
    const math = { type: "math", tokens: [{ type: "number", value: 3 }] };
    expect(
      isBlock({
        type: "paragraph",
        children: [text, { type: "strong", children: [text, math] }],
      }),
    ).toBe(true);
    expect(
      isBlock({
        type: "paragraph",
        children: [
          { type: "strong", children: [{ type: "strong", children: [text] }] },
        ],
      }),
    ).toBe(false);
  });

  it("needs a picture to be an SVG kept in the lesson, with its description", () => {
    const isBlock = valid(blockSchema);
    const src = "data:image/svg+xml;base64,PHN2Zy8+";
    expect(isBlock({ type: "image", src, alt: "خط الأعداد" })).toBe(true);
    expect(isBlock({ type: "image", src, alt: " " })).toBe(false);
    expect(
      isBlock({ type: "image", src: "/number-line.svg", alt: "خط الأعداد" }),
    ).toBe(false);
  });

  it("needs a lesson to have a body", () => {
    const line = [text];
    const lesson = {
      objective: line,
      body: [{ type: "paragraph", children: line }],
      check: { question: line, answer: line },
    };
    expect(valid(lessonSchema)(lesson)).toBe(true);
    expect(valid(lessonSchema)({ ...lesson, body: [] })).toBe(false);
  });
});

describe("what the build writes", () => {
  const line = [{ type: "text" as const, text: "نص" }];
  const bundle: UnitBundle = {
    curriculum: "sample",
    subject: "math",
    grade: 7,
    unit: "demo",
    title: "وحدة",
    published: true,
    contentVersion: "0123456789abcdef",
    skills: [
      {
        id: "add",
        title: "الجمع",
        kind: "core",
        prerequisites: [],
        lesson: {
          objective: line,
          body: [{ type: "paragraph", children: line }],
          check: { question: line, answer: line },
        },
      },
    ],
    diagnostic: ["add"],
  };

  it("accepts a unit's bundle", () => {
    expect(unitBundleSchema.parse(bundle)).toEqual(bundle);
  });

  it("needs a content version of 16 hexadecimal digits", () => {
    const isBundle = valid(unitBundleSchema);
    expect(isBundle({ ...bundle, contentVersion: "0123456789ABCDEF" })).toBe(
      false,
    );
    expect(isBundle({ ...bundle, contentVersion: "0123" })).toBe(false);
  });

  it("needs a grade from 1 to 12", () => {
    expect(valid(unitBundleSchema)({ ...bundle, grade: 13 })).toBe(false);
  });

  it("accepts a catalog, including a grade with no units yet", () => {
    const catalog = {
      subjects: [
        {
          curriculum: "sample",
          subject: "math",
          grade: 7,
          title: "الرياضيات",
          units: [],
        },
      ],
    };
    expect(catalogSchema.parse(catalog)).toEqual(catalog);
  });
});
