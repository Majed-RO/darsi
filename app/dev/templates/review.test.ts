import { describe, expect, it } from "vitest";

import type { Line, UnitBundle } from "@/domain/content";
import type { ExercisePattern, Purpose } from "@/domain/exercise-pattern";
import type { ItemTemplate, Level } from "@/domain/item";
import { MAX_SEED } from "@/domain/rng";

import {
  builtSkillTitle,
  type CheckedSkill,
  checkedSkills,
  type CheckedTemplate,
  entryLine,
  EXAMPLES,
  example,
  exampleSeeds,
  firstSeed,
  librarySectionId,
  nextFirstSeed,
  purposeMix,
  skillPartId,
  skillSectionId,
  skillTitle,
  templatePartId,
  templatesFollowing,
  templatesOfSkill,
} from "./review";

const base = {
  id: "add",
  version: 1,
  level: 1,
  reviewed: true,
  ranges: { a: [2, 9], b: [2, 9] },
  generate: (random) => ({ a: random.int(2, 9), b: random.int(2, 9) }),
  question: "ما ناتج `{a} + {b}`؟",
  hints: ["اجمع.", "ابدأ من `{a}`."],
  solution: ["`{a} + {b}`."],
} satisfies Partial<ItemTemplate<"a" | "b">>;

const numberTemplate = {
  ...base,
  kind: "number",
  answerOf: ({ a, b }) => a + b,
  misconceptions: [
    {
      id: "multiplied",
      answerOf: ({ a, b }) => a * b,
      message: "ضربت `{a}` في `{b}`.",
    },
  ],
} satisfies ItemTemplate<"a" | "b">;

const choiceTemplate = {
  ...base,
  kind: "choice",
  derived: ({ a, b }) => ({ sum: a + b, product: a * b }),
  options: ["`{sum}`", "`{product}`"],
  answerOf: () => 0,
  misconceptions: [
    { id: "multiplied", answerOf: () => 1, message: "ضربت العددين." },
  ],
} satisfies ItemTemplate<"a" | "b">;

/** The numbers of a line's math, in reading order. */
const numbersIn = (line: Line) =>
  line.flatMap((inline) =>
    inline.type === "math"
      ? inline.tokens.flatMap((token) =>
          token.type === "number" ? [token.value] : [],
        )
      : [],
  );

describe("example", () => {
  it("fills every text of a number question, with each misconception's answer", () => {
    const shown = example(numberTemplate, 7);
    if (!shown.ok) throw new Error(shown.problem);

    const [a = 0, b = 0] = numbersIn(shown.question.line);
    expect(shown).toMatchObject({
      seed: 7,
      answer: { kind: "number", value: a + b },
      misconceptions: [
        { id: "multiplied", answer: { kind: "number", value: a * b } },
      ],
    });
    expect(shown.options).toBeUndefined();
    expect(numbersIn(shown.misconceptions[0]?.message.line ?? [])).toEqual([
      a,
      b,
    ]);
    expect(shown.hints.map(({ line }) => numbersIn(line))).toEqual([[], [a]]);
    expect(shown.solution.map(({ line }) => numbersIn(line))).toEqual([[a, b]]);
  });

  it("tells which misconceptions' messages a student sees on the item, as the practice screen decides", () => {
    // On a = b = 2 the product is the sum, so multiplying gives the right
    // answer; doubling a gives the same wrong answer as adding a twice.
    const template = {
      ...numberTemplate,
      generate: () => ({ a: 2, b: 2 }),
      misconceptions: [
        { id: "multiplied", answerOf: ({ a, b }) => a * b, message: "ضربت." },
        { id: "doubled", answerOf: ({ a }) => 2 * a + 1, message: "ضاعفت." },
        { id: "added-twice", answerOf: ({ a }) => a + a + 1, message: "كرّرت." },
        { id: "subtracted", answerOf: ({ a, b }) => a - b, message: "طرحت." },
      ],
    } satisfies ItemTemplate<"a" | "b">;

    const shown = example(template, 0);
    if (!shown.ok) throw new Error(shown.problem);

    expect(shown.misconceptions.map(({ id, shows }) => [id, shows])).toEqual([
      ["multiplied", { kind: "right-answer" }],
      ["doubled", { kind: "shared", with: ["added-twice"] }],
      ["added-twice", { kind: "shared", with: ["doubled"] }],
      ["subtracted", { kind: "message" }],
    ]);
  });

  it("marks a choice's correct option and shows a misconception's option", () => {
    const shown = example(choiceTemplate, 3);
    if (!shown.ok) throw new Error(shown.problem);

    expect(shown.options).toHaveLength(2);
    const correct = shown.options?.filter((option) => option.correct) ?? [];
    expect(correct).toHaveLength(1);
    expect(shown.answer).toEqual({ kind: "choice", option: correct[0]?.text });
    const wrong = shown.options?.find((option) => !option.correct);
    expect(shown.misconceptions[0]?.answer).toEqual({
      kind: "choice",
      option: wrong?.text,
    });
  });

  it("shows what went wrong instead of throwing", () => {
    // 1 is outside the template's range for a.
    const broken = {
      ...numberTemplate,
      generate: () => ({ a: 1, b: 2 }),
    } satisfies ItemTemplate<"a" | "b">;

    const shown = example(broken, 0);
    expect(shown).toMatchObject({ seed: 0, ok: false });
    expect(!shown.ok && shown.problem).toMatch(/\S/);
  });

  it("reports an answer that can't be shown, which the page couldn't draw", () => {
    const broken = {
      ...numberTemplate,
      misconceptions: [
        { id: "multiplied", answerOf: () => Number.NaN, message: "ضربت." },
      ],
    } satisfies ItemTemplate<"a" | "b">;

    const shown = example(broken, 0);
    expect(shown).toMatchObject({ seed: 0, ok: false });
    expect(!shown.ok && shown.problem).toContain("multiplied");
  });
});

describe("misconception entries", () => {
  it("turns an entry's text into a line, math included", () => {
    expect(numbersIn(entryLine("يكتب `-3 + 5 = -8`."))).toEqual([-3, 5, -8]);
  });

  it("finds a skill's title in any built unit of the subject", () => {
    const unit = (name: string, subject: string, skills: string[]) =>
      ({
        curriculum: "palestine",
        subject,
        grade: 7,
        unit: name,
        skills: skills.map((id) => ({ id, title: `title of ${id}` })),
      }) as unknown as UnitBundle;
    const units = [
      unit("first", "math", ["add"]),
      unit("second", "math", ["multiply"]),
      unit("other", "science", ["measure"]),
    ];

    expect(skillTitle(units, math, "multiply")).toBe("title of multiply");
    // Not another subject's skill: its ID stands instead.
    expect(skillTitle(units, math, "measure")).toBe("measure");
    expect(builtSkillTitle(units, math, "measure")).toBeUndefined();
  });
});

const math = { curriculum: "palestine", subject: "math" };

const pattern = (id: string, change: Partial<ExercisePattern> = {}) =>
  ({
    id,
    skills: ["add"],
    purpose: "direct",
    levels: [1, 2],
    answer: { book: [], darsi: ["number"] },
    misconceptions: ["multiplied"],
    reviewed: true,
    retired: false,
    ...change,
  }) as ExercisePattern;

describe("checkedSkills", () => {
  const libraries = [
    {
      ...math,
      entries: [
        pattern("rule"),
        pattern("why", { skills: ["order"], purpose: "reasoning" }),
        pattern("draft", { reviewed: false }),
      ],
    },
  ];
  const place = { ...math, grade: 7, unit: "demo" };
  /** The check of the skill "add" with these templates. */
  const check = (
    templates: ItemTemplate[],
    { published = false, subject = "math" } = {},
  ) => {
    const unit = { ...place, subject, published } as unknown as UnitBundle;
    const skills = [{ ...place, subject, skill: "add", templates }];
    return checkedSkills(skills, [unit], libraries)[0]?.templates;
  };

  it("gives each template its pattern, and what the build would refuse", () => {
    const fits = { ...numberTemplate, pattern: "rule" };
    const another = { ...numberTemplate, pattern: "why" };
    const gone = { ...numberTemplate, pattern: "gone" };

    expect(check([fits, another, gone, numberTemplate])).toEqual([
      { template: fits, pattern: libraries[0]?.entries[0], problems: [] },
      {
        template: another,
        pattern: libraries[0]?.entries[1],
        problems: [expect.stringMatching(/"why": its skill "add" isn't one/)],
      },
      {
        template: gone,
        pattern: undefined,
        problems: [expect.stringMatching(/"gone" isn't in the subject's/)],
      },
      {
        template: numberTemplate,
        pattern: undefined,
        problems: [expect.stringMatching(/^it names no pattern/)],
      },
    ]);
  });

  it("refuses an unreviewed pattern only in a published unit", () => {
    const template = { ...numberTemplate, pattern: "draft" };
    expect(check([template])?.[0]?.problems).toEqual([]);
    expect(check([template], { published: true })?.[0]?.problems).toEqual([
      expect.stringMatching(/^the unit is published/),
    ]);
  });

  it("asks for no pattern in a subject without a library", () => {
    expect(check([numberTemplate], { subject: "science" })).toEqual([
      { template: numberTemplate, pattern: undefined, problems: [] },
    ]);
  });

  it("reports a broken template's error instead of throwing", () => {
    const broken = {
      ...numberTemplate,
      pattern: "rule",
      misconceptions: undefined,
    } as unknown as ItemTemplate;
    expect(check([broken])?.[0]?.problems).toEqual([
      expect.stringMatching(/TypeError/),
    ]);
  });
});

/** A checked template; one that's refused still has the pattern it names. */
const checked = (
  id: string,
  level: Level,
  purpose?: Purpose,
  refused = false,
): CheckedTemplate => ({
  template: { ...numberTemplate, id, level },
  pattern: purpose && pattern(purpose, { purpose }),
  problems: refused ? ["it doesn't fit"] : [],
});

describe("purposeMix", () => {
  const mixOf = (
    ...templates: [level: Level, purpose?: Purpose, refused?: boolean][]
  ) => purposeMix(templates.map((t, i) => checked(`template-${i + 1}`, ...t)));

  it("counts the templates of each purpose, from direct on", () => {
    expect(
      mixOf([1, "application"], [1, "direct"], [2, "direct"], [2, "reasoning"]),
    ).toEqual({
      counts: [
        { purpose: "direct", count: 2 },
        { purpose: "application", count: 1 },
        { purpose: "reasoning", count: 1 },
      ],
      directOnlyTop: false,
    });
  });

  it("flags a top level with direct questions only, whatever the others are", () => {
    expect(
      mixOf([1, "application"], [2, "direct"], [2, "direct"])?.directOnlyTop,
    ).toBe(true);
    expect(mixOf([1, "direct"], [2, "application"])?.directOnlyTop).toBe(false);
  });

  it("doesn't count a template the build would refuse, or let it hide the flag", () => {
    expect(mixOf([2, "direct"], [2, "reasoning", true])).toEqual({
      counts: [{ purpose: "direct", count: 1 }],
      directOnlyTop: true,
    });
  });

  it("doesn't flag a top level where no template follows a pattern", () => {
    expect(mixOf([1, "direct"], [2, "reasoning", true])).toEqual({
      counts: [{ purpose: "direct", count: 1 }],
      directOnlyTop: false,
    });
  });

  it("gives nothing when no template follows a pattern", () => {
    expect(mixOf([1], [2])).toBeUndefined();
    expect(mixOf([1, "direct", true])).toBeUndefined();
    expect(mixOf()).toBeUndefined();
  });
});

describe("templatesFollowing", () => {
  it("lists the subject's templates that follow the pattern, with their skills", () => {
    const entry = (
      subject: string,
      skill: string,
      ...templates: CheckedTemplate[]
    ): CheckedSkill => ({
      ...math,
      subject,
      grade: 7,
      unit: "demo",
      skill,
      templates,
    });
    const skills = [
      entry(
        "math",
        "add",
        checked("first", 1, "direct"),
        checked("second", 1, "application"),
        checked("refused", 2, "direct", true),
      ),
      entry(
        "math",
        "order",
        checked("no-pattern", 1),
        checked("last", 1, "direct"),
      ),
      entry("science", "measure", checked("first", 1, "direct")),
    ];

    expect(templatesFollowing(skills, math, "direct")).toEqual([
      "add/first",
      "order/last",
    ]);
    expect(templatesFollowing(skills, math, "unused")).toEqual([]);
  });
});

describe("templatesOfSkill", () => {
  it("finds a skill's templates in its own unit and grade, or none", () => {
    const first = checked("first", 1);
    const other = checked("other", 1);
    const entry = (
      grade: number,
      unit: string,
      templates: CheckedTemplate[],
    ): CheckedSkill => ({ ...math, grade, unit, skill: "add", templates });
    const skills = [
      entry(8, "demo", [other]),
      entry(7, "other", [other]),
      entry(7, "demo", [first]),
    ];
    const unit = { ...math, grade: 7, unit: "demo" } as unknown as UnitBundle;

    expect(templatesOfSkill(skills, unit, "add")).toEqual([first]);
    expect(templatesOfSkill(skills, unit, "order")).toEqual([]);
  });
});

describe("section IDs", () => {
  it("names a skill's section by its subject, unique within the page", () => {
    expect(skillSectionId(math, "add")).toBe("skill/palestine/math/add");
    expect(skillSectionId({ ...math, subject: "science" }, "add")).not.toBe(
      skillSectionId(math, "add"),
    );
  });

  it("never gives two skills the same ID, however their names split", () => {
    expect(skillSectionId(math, "add-integers")).not.toBe(
      skillSectionId({ ...math, subject: "math-add" }, "integers"),
    );
    expect(skillSectionId({ curriculum: "a-b", subject: "c" }, "d")).not.toBe(
      skillSectionId({ curriculum: "a", subject: "b-c" }, "d"),
    );
  });

  it("names each library of a subject apart from the other, and from other subjects", () => {
    expect(librarySectionId("misconceptions", math)).toBe(
      "misconceptions/palestine/math",
    );
    expect(librarySectionId("patterns", math)).toBe("patterns/palestine/math");
    expect(
      librarySectionId("patterns", { curriculum: "a-b", subject: "c" }),
    ).not.toBe(
      librarySectionId("patterns", { curriculum: "a", subject: "b-c" }),
    );
  });

  it("names a skill's lesson, second explanation and templates apart from each other and from other skills", () => {
    const add = skillSectionId(math, "add");
    const ids = [
      skillPartId(add, "lesson"),
      skillPartId(add, "another-way"),
      templatePartId(add, "lesson"),
      templatePartId(add, "another-way"),
      skillSectionId(math, "add-lesson"),
      skillPartId(skillSectionId(math, "add-lesson"), "lesson"),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("seeds", () => {
  it("reads the first seed from the address, or starts at 0", () => {
    expect(firstSeed("12")).toBe(12);
    expect(firstSeed(String(MAX_SEED))).toBe(MAX_SEED);
    for (const from of [
      undefined,
      "",
      "-1",
      "1.5",
      "x",
      ["3"],
      String(MAX_SEED + 1),
    ]) {
      expect(firstSeed(from)).toBe(0);
    }
  });

  it("shows a few seeds from the first, never past the last", () => {
    expect(exampleSeeds(10)).toEqual([10, 11, 12]);
    expect(EXAMPLES).toBe(3);
    expect(exampleSeeds(MAX_SEED - 1)).toEqual([MAX_SEED - 1, MAX_SEED]);
  });

  it("moves on to the next seeds, back to 0 after the last", () => {
    expect(nextFirstSeed(0)).toBe(3);
    expect(nextFirstSeed(MAX_SEED - 1)).toBe(0);
  });
});
