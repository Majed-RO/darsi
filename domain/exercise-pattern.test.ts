import { describe, expect, it } from "vitest";

import {
  misfits,
  patternProblems,
  type PatternsFile,
  patternsFileSchema,
} from "./exercise-pattern";

const book = {
  title: "كتاب للاختبار",
  grade: 3,
  edition: "الطبعة `2`، `2020`",
};

const fromBook = {
  id: "missing-factor",
  skills: ["multiply", "divide"],
  archetype: "يُعطى ناتج الضرب وأحد العددين، ويُطلب العدد الآخر.",
  purpose: "reasoning",
  levels: [2, 3],
  answer: { book: ["fill-in", "explanation"], darsi: ["number", "choice"] },
  misconceptions: ["added-instead"],
  variation: {
    varies: "العددان.",
    stays: "الناتج من مضاعفات العدد المعطى، مثل `12` و`3`.",
    avoid: "قصص الكتاب وأعداده.",
  },
  source: "book",
  places: [
    { book, lesson: "5-2", pages: [64, 65] },
    { book, lesson: "اختبار ذاتي", pages: [80] },
  ],
  reviewed: true,
  retired: false,
} satisfies PatternsFile[number];

/** The least an entry gives: Darsi's own pattern, with no misconceptions. */
const own = {
  id: "one-operation",
  skills: ["multiply"],
  archetype: "يُعطى عددان، ويُطلب الناتج.",
  purpose: "direct",
  levels: [1],
  answer: { darsi: ["number"] },
  variation: { varies: "العددان.", stays: "عملية واحدة." },
  source: "own",
  reviewed: false,
} satisfies PatternsFile[number];

/** What's wrong with a library, each with where it is, or nothing. */
const issues = (file: unknown) => {
  const parsed = patternsFileSchema.safeParse(file);
  return parsed.success
    ? []
    : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

describe("patternsFileSchema", () => {
  it("accepts a book's pattern and Darsi's own, filling in what's left out", () => {
    expect(patternsFileSchema.parse([fromBook, own])).toEqual([
      fromBook,
      {
        ...own,
        answer: { book: [], darsi: ["number"] },
        misconceptions: [],
        places: [],
        retired: false,
      },
    ]);
    expect(issues([])).toEqual([]);
  });

  it("accepts a pattern Darsi can't ask yet", () => {
    const answer = { book: ["open-answer"], darsi: [] };
    expect(issues([{ ...fromBook, answer }])).toEqual([]);
  });

  it("refuses a pattern defined twice", () => {
    expect(issues([own, own])).toEqual([
      '1.id: the pattern "one-operation" is defined twice',
    ]);
  });

  it.each<[string, object, RegExp]>([
    ["no skill", { skills: [] }, /^0\.skills: /],
    [
      "a skill named twice",
      { skills: ["a", "a"] },
      /^0\.skills: a skill is named twice$/,
    ],
    [
      "a digit outside math",
      { archetype: "يُعطى 3 أعداد." },
      /^0\.archetype: a digit outside math/,
    ],
    [
      "a placeholder, since a pattern belongs to no item",
      { variation: { ...fromBook.variation, varies: "العدد `{a}`." } },
      /^0\.variation\.varies: .*placeholders/,
    ],
    [
      "variation rules that leave out what stays",
      { variation: { varies: "العددان." } },
      /^0\.variation\.stays: /,
    ],
    ["a purpose it doesn't know", { purpose: "fun" }, /^0\.purpose: /],
    ["no level", { levels: [] }, /^0\.levels: /],
    ["a level past the last", { levels: [4] }, /^0\.levels\.0: /],
    [
      "an answer kind Darsi doesn't have",
      { answer: { ...fromBook.answer, darsi: ["ordered-list"] } },
      /^0\.answer\.darsi\.0: /,
    ],
    [
      "a misconception named twice",
      { misconceptions: ["a", "a"] },
      /^0\.misconceptions: a misconception is named twice$/,
    ],
    [
      "a place without its pages",
      { places: [{ book, lesson: "5-2", pages: [] }] },
      /^0\.places\.0\.pages: /,
    ],
    [
      "a book without its edition",
      {
        places: [
          { book: { title: "كتاب", grade: 3 }, lesson: "5-2", pages: [1] },
        ],
      },
      /^0\.places\.0\.book\.edition: /,
    ],
    [
      "a book's pattern without its place",
      { places: [] },
      /^0\.places: a book's pattern gives its places/,
    ],
    [
      "a book's pattern without the book's answer formats",
      { answer: { darsi: ["number"] } },
      /^0\.answer\.book: a book's pattern gives the book's answer formats/,
    ],
    ["no review state", { reviewed: undefined }, /^0\.reviewed: /],
    ["a field it doesn't know", { grades: [7] }, /grades/],
  ])("refuses %s", (_, change, message) => {
    expect(issues([{ ...fromBook, ...change }])).toEqual([
      expect.stringMatching(message),
    ]);
  });

  it("refuses a book's places and formats in Darsi's own pattern", () => {
    expect(
      issues([{ ...own, places: fromBook.places, answer: fromBook.answer }]),
    ).toEqual([
      expect.stringMatching(/^0\.places: .*Darsi's own has none$/),
      expect.stringMatching(/^0\.answer\.book: .*Darsi's own has none$/),
    ]);
  });
});

describe("patternProblems", () => {
  const [pattern] = patternsFileSchema.parse([fromBook]);
  const template = {
    pattern: "missing-factor",
    kind: "number",
    level: 2,
    misconceptions: [],
  } as const;
  const draft = { skill: "multiply", published: false };
  const published = { skill: "multiply", published: true };

  it("finds nothing wrong with a template that fits its pattern", () => {
    expect(patternProblems(template, draft, [pattern!])).toEqual([]);
    expect(patternProblems(template, published, [pattern!])).toEqual([]);
  });

  it("asks for a pattern once the subject has a library, even an empty one", () => {
    const unnamed = { ...template, pattern: undefined };
    expect(patternProblems(unnamed, draft, "none")).toEqual([]);
    expect(patternProblems(unnamed, draft, [])).toEqual([
      expect.stringMatching(/^it names no pattern/),
    ]);
  });

  it("refuses a pattern the subject doesn't have", () => {
    const missing = [
      "the pattern \"missing-factor\" isn't in the subject's patterns.ts",
    ];
    expect(patternProblems(template, draft, [])).toEqual(missing);
    expect(patternProblems(template, draft, "none")).toEqual(missing);
  });

  it("gives every reason at once, and asks for a review only once published", () => {
    const retired = { ...pattern!, retired: true, reviewed: false };
    const misfit = { ...template, level: 1 } as const;
    const reasons = [
      "it doesn't fit the pattern \"missing-factor\": its level 1 isn't one of the pattern's (2, 3)",
      expect.stringMatching(/is retired in patterns\.ts/),
    ];
    expect(patternProblems(misfit, draft, [retired])).toEqual(reasons);
    expect(patternProblems(misfit, published, [retired])).toEqual([
      ...reasons,
      expect.stringMatching(/^the unit is published/),
    ]);
  });
});

describe("misfits", () => {
  const [pattern] = patternsFileSchema.parse([fromBook]);
  const template = {
    kind: "number",
    level: 2,
    misconceptions: [{ id: "added-instead" }],
  } as const;

  it("accepts each kind, level and skill of the pattern, with or without its misconceptions", () => {
    expect(misfits(template, "multiply", pattern!)).toEqual([]);
    expect(
      misfits(
        { kind: "choice", level: 3, misconceptions: [] },
        "divide",
        pattern!,
      ),
    ).toEqual([]);
  });

  it("names everything that doesn't fit, with what would", () => {
    expect(
      misfits(
        {
          kind: "compare",
          level: 1,
          misconceptions: [{ id: "added-instead" }, { id: "wrong-sign" }],
        },
        "add",
        pattern!,
      ),
    ).toEqual([
      "its skill \"add\" isn't one of the pattern's (multiply, divide)",
      "its level 1 isn't one of the pattern's (2, 3)",
      'its answer kind "compare" isn\'t one Darsi asks the pattern in (number, choice)',
      "its misconception \"wrong-sign\" isn't one of the pattern's: add it there if the pattern can show it",
    ]);
  });

  it("refuses any template of a pattern Darsi can't ask yet", () => {
    const answer = { book: ["open-answer" as const], darsi: [] };
    expect(misfits(template, "multiply", { ...pattern!, answer })).toEqual([
      'its answer kind "number" isn\'t one Darsi asks the pattern in (none)',
    ]);
  });
});
