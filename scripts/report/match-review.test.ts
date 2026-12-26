import { describe, expect, it } from "vitest";

import { encodeAnswer } from "@/domain/answer";
import {
  generateItem,
  type ItemTemplate,
  type SkillTemplates,
} from "@/domain/item";
import { Answers, matched, RIGHT, type Try, UNIT } from "@/test/stored-answers";

import { matchReview } from "./match-review.ts";

const typed: ItemTemplate<"a" | "b"> = {
  id: "typed",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "number",
  ranges: { a: [1, 9], b: [1, 9] },
  generate: (random) => ({ a: random.int(1, 9), b: random.int(1, 9) }),
  answerOf: ({ a, b }) => a - b,
  question: "ما ناتج `{a} - {b}`؟",
  misconceptions: [],
  hints: ["تلميح", "تلميح"],
  solution: ["الحل"],
};

const choice: ItemTemplate<"a"> = {
  id: "choice",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "choice",
  ranges: { a: [1, 9] },
  generate: (random) => ({ a: random.int(1, 9) }),
  answerOf: () => 0,
  question: "أيّ عدد؟",
  options: ["العدد `{a}`", "العدد **الآخر**"],
  misconceptions: [],
  hints: ["تلميح", "تلميح"],
  solution: ["الحل"],
};

const marked: ItemTemplate<"a"> = {
  ...choice,
  id: "marked",
  kind: "number",
  answerOf: ({ a }) => a,
  question: {
    text: "ما العدد عند النقطة؟",
    numberLine: {
      from: -10,
      to: 10,
      step: 2,
      points: [{ at: "a", label: false }],
      arcs: [{ from: 0, to: 4, arrow: true }],
    },
  },
  options: undefined,
  conclusion: undefined,
};

const templates = [
  { ...UNIT, skill: "add", templates: [typed, choice, marked] },
] as unknown as SkillTemplates[];

const review = (template: ItemTemplate, given: Try) => {
  const { numbers, seed } = generateItem(template, 7);
  const { all } = new Answers().question(
    "add",
    1,
    {
      templateId: template.id,
      numbers,
      seed,
      ...matched("swapped"),
      ...given,
    },
    RIGHT,
  );
  return matchReview({
    answers: all,
    templates,
    misconceptions: [
      {
        curriculum: "palestine",
        subject: "math",
        entries: [
          {
            id: "swapped",
            title: "تبديل العددين",
            belief: "يطرح الأول من الثاني.",
            review: [],
            reviewed: true,
            source: "teaching",
            retired: false,
          },
        ],
      },
    ],
  });
};

const CHANGED = "The question has changed since";

describe("matchReview", () => {
  it("shows the question, the answer and the belief it matched", () => {
    const { a, b } = generateItem(typed as ItemTemplate, 7).numbers;
    const [shown, ...others] = review(typed as ItemTemplate, { answer: "-3" });
    expect(others).toEqual([]);
    expect(shown).toContain("1 of 1: add, level 1");
    expect(shown).toContain(`ما ناتج ${a} - ${b}؟`);
    expect(shown).toContain("Answer:   -3");
    expect(shown).toContain("يطرح الأول من الثاني.");
  });

  it("shows a chosen option by its text", () => {
    const [shown] = review(choice as ItemTemplate, {
      answer: encodeAnswer("choice", 1),
    });
    expect(shown).toContain("Answer:   العدد الآخر");
  });

  it("tells what the question's number line shows", () => {
    const { a } = generateItem(marked as ItemTemplate, 7).numbers;
    const [shown] = review(marked as ItemTemplate, { answer: "5" });
    expect(shown).toContain(
      `  Drawing:  number line from -10 to 10, a number every 2; point at ${a} (number not shown); move from 0 to 4\n`,
    );
  });

  it("doesn't guess at a question whose template has changed", () => {
    const template = typed as ItemTemplate;
    expect(review(template, { templateVersion: 2 })[0]).toContain(CHANGED);
    expect(review(template, { templateId: "gone" })[0]).toContain(CHANGED);
    expect(review(template, { numbers: { a: 99, b: 1 } })[0]).toContain(
      CHANGED,
    );
  });

  it("never prints a stored text that isn't an answer", () => {
    const [shown] = review(typed as ItemTemplate, { answer: "\u001b[2J" });
    expect(shown).toContain(CHANGED);
    expect(shown).not.toContain("\u001b");
  });
});
