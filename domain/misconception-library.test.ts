import { describe, expect, it } from "vitest";

import {
  findEntry,
  type MisconceptionsFile,
  misconceptionsFileSchema,
  reviewSkills,
} from "./misconception-library";

const entry = {
  id: "added-instead",
  title: "يجمع بدل أن يضرب",
  belief: "يجمع العددين بدل أن يضربهما، فيكتب `3 × 4 = 7`.",
  review: ["multiply"],
  reviewed: true,
  source: "teaching",
} satisfies MisconceptionsFile[number];

/** The messages of what's wrong with a library, or none. */
const issues = (file: unknown) => {
  const parsed = misconceptionsFileSchema.safeParse(file);
  return parsed.success ? [] : parsed.error.issues.map((i) => i.message);
};

describe("misconceptionsFileSchema", () => {
  it("accepts a library, filling in what an entry may leave out", () => {
    const withoutReview = { ...entry, review: undefined };
    expect(
      misconceptionsFileSchema.parse([
        entry,
        { ...withoutReview, id: "left-to-right", source: "observed" },
      ]),
    ).toEqual([
      { ...entry, retired: false },
      {
        ...withoutReview,
        id: "left-to-right",
        source: "observed",
        review: [],
        retired: false,
      },
    ]);
    expect(issues([])).toEqual([]);
  });

  it("refuses an entry defined twice", () => {
    expect(issues([entry, entry])).toEqual([
      'the misconception "added-instead" is defined twice',
    ]);
  });

  it.each<[string, object, RegExp]>([
    ["a digit outside math", { title: "يجمع 3 و4" }, /digit|math/i],
    [
      "a placeholder, since an entry belongs to no item",
      { belief: "يكتب `{a} + {b}`." },
      /placeholders/,
    ],
    ["an empty text", { title: "  " }, /./],
    ["a source it doesn't know", { source: "ai" }, /./],
    ["a skill to review named twice", { review: ["a", "a"] }, /named twice/],
    ["an ID that isn't one", { id: "Added Instead" }, /./],
    ["a field it doesn't know", { answerOf: () => 1 }, /answerOf/],
    ["no review state", { reviewed: undefined }, /./],
  ])("refuses %s", (_, change, message) => {
    expect(issues([{ ...entry, ...change }])).toEqual([
      expect.stringMatching(message),
    ]);
  });
});

describe("findEntry", () => {
  const libraries = [
    {
      curriculum: "palestine",
      subject: "math",
      entries: misconceptionsFileSchema.parse([entry]),
    },
  ];

  it("finds an entry in its own subject's library only", () => {
    const math = { curriculum: "palestine", subject: "math" };
    expect(findEntry(libraries, math, "added-instead")?.title).toBe(
      entry.title,
    );
    expect(findEntry(libraries, math, "unknown")).toBeUndefined();
    expect(
      findEntry(
        libraries,
        { curriculum: "palestine", subject: "science" },
        "added-instead",
      ),
    ).toBeUndefined();
  });
});

describe("reviewSkills", () => {
  it("suggests every review skill but the one being practised", () => {
    const review = { review: ["number-line", "multiply"] };
    expect(reviewSkills(review, "add-integers")).toEqual([
      "number-line",
      "multiply",
    ]);
    expect(reviewSkills(review, "multiply")).toEqual(["number-line"]);
  });
});
