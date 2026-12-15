import { describe, expect, it } from "vitest";

import type { Line, UnitBundle } from "@/domain/content";
import type { ItemTemplate } from "@/domain/item";
import { MAX_SEED } from "@/domain/rng";

import {
  entryLine,
  EXAMPLES,
  example,
  exampleSeeds,
  firstSeed,
  nextFirstSeed,
  skillTitle,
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
    const math = { curriculum: "palestine", subject: "math" };

    expect(skillTitle(units, math, "multiply")).toBe("title of multiply");
    // Not another subject's skill: its ID stands instead.
    expect(skillTitle(units, math, "measure")).toBe("measure");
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
