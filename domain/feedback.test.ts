import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { MAX_HINTS, MAX_TRIES } from "./attempt";
import {
  afterAnswer,
  canAskHint,
  misconceptionMessage,
  NEW_QUESTION,
  offersAnotherWay,
  questionOutcome,
  type QuestionState,
  REPEAT_TIMES,
  REPEAT_WITHIN,
  repeatedMisconceptions,
  reviewSuggestion,
  shownHints,
  withHint,
  workedSolution,
} from "./feedback";
import { type Checked, type ItemTemplate } from "./item";
import { outcomeOf, type PastAttempt, type SkillPlace } from "./practice-round";

const SKILL: SkillPlace = {
  curriculum: "palestine",
  subject: "math",
  grade: 7,
  unit: "order-of-operations",
  skill: "without-brackets",
};

const addThenMultiply = {
  id: "add-then-multiply",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "number",
  ranges: { a: [2, 9], b: [2, 9], c: [2, 9] },
  generate: (random) => ({
    a: random.int(2, 9),
    b: random.int(2, 9),
    c: random.int(2, 9),
  }),
  derived: ({ b, c }) => ({ bc: b * c }),
  answerOf: ({ a, b, c }) => a + b * c,
  question: "ما ناتج `{a} + {b} × {c}`؟",
  misconceptions: [
    {
      id: "left-to-right",
      answerOf: ({ a, b, c }) => (a + b) * c,
      message: "يبدو أنك جمعت أولًا.",
    },
    {
      id: "added-instead",
      answerOf: ({ a, b, c }) => a + b + c,
      message: "هل ضربت `{b} × {c}`؟",
    },
  ],
  hints: ["أي العمليتين نبدأ بها؟", "اضرب `{b} × {c}` أولًا."],
  solution: ["نضرب: `{b} × {c} = {bc}`.", "ثم نجمع: `{a} + {bc} = {answer}`."],
} satisfies ItemTemplate<"a" | "b" | "c">;

const RIGHT: Checked = { correct: true };
const UNMATCHED: Checked = { correct: false };
const ADDED: Checked = {
  correct: false,
  misconception: { id: "added-instead" },
};

/** The question after each of the answers, in turn. */
function answered(
  answers: readonly Checked[],
  from = NEW_QUESTION,
): QuestionState {
  return answers.reduce(afterAnswer, from);
}

describe("a question's tries", () => {
  it("gives a second try after a wrong first answer, with its misconception", () => {
    expect(answered([ADDED])).toEqual({
      tryNumber: 2,
      hints: 0,
      shown: { kind: "try-again", misconception: "added-instead" },
    });
  });

  it("gives a second try with no misconception when none was attributed", () => {
    expect(answered([UNMATCHED]).shown).toEqual({ kind: "try-again" });
    // An ambiguous answer is attributed to none, so the general text shows.
    const ambiguous = { correct: false, ambiguous: ["a", "b"] };
    expect(answered([ambiguous]).shown).toEqual({ kind: "try-again" });
  });

  it("ends the question finally wrong after a second wrong answer, with its own misconception", () => {
    const question = answered([UNMATCHED, ADDED]);
    expect(MAX_TRIES).toBe(2);
    expect(question.shown).toEqual({
      kind: "wrong",
      misconception: "added-instead",
    });
    expect(questionOutcome(question)).toBe("wrong");
  });

  it("ends the question with a right answer: clean on the first try without a hint", () => {
    expect(questionOutcome(answered([RIGHT]))).toBe("clean");
  });

  it("counts a right second try as helped", () => {
    expect(questionOutcome(answered([ADDED, RIGHT]))).toBe("helped");
  });

  it("counts a right answer after a hint as helped", () => {
    expect(questionOutcome(answered([RIGHT], withHint(NEW_QUESTION)))).toBe(
      "helped",
    );
  });

  // The praise follows the try: a hint doesn't make it a second try.
  it("keeps the try a right answer came on", () => {
    expect(answered([RIGHT], withHint(NEW_QUESTION)).tryNumber).toBe(1);
    expect(answered([ADDED, RIGHT]).tryNumber).toBe(2);
  });

  it("has no outcome while a try is left", () => {
    expect(questionOutcome(NEW_QUESTION)).toBeUndefined();
    expect(questionOutcome(answered([ADDED]))).toBeUndefined();
  });

  it("refuses an answer after the question ended", () => {
    expect(() => afterAnswer(answered([RIGHT]), RIGHT)).toThrow(/ended/);
    expect(() => afterAnswer(answered([ADDED, ADDED]), RIGHT)).toThrow(/ended/);
  });
});

describe("hints", () => {
  it("shows at most two, one at a time", () => {
    expect(MAX_HINTS).toBe(2);
    const once = withHint(NEW_QUESTION);
    const twice = withHint(once);
    expect([once.hints, twice.hints]).toEqual([1, 2]);
    expect(canAskHint(twice)).toBe(false);
    expect(withHint(twice)).toBe(twice);
  });

  it("can be asked for between the tries, and keeps the count", () => {
    const question = withHint(answered([ADDED]));
    expect(question).toMatchObject({ tryNumber: 2, hints: 1 });
    expect(answered([RIGHT], question).hints).toBe(1);
  });

  it("can't be asked for once the question ended", () => {
    expect(canAskHint(answered([RIGHT]))).toBe(false);
    expect(canAskHint(answered([ADDED, ADDED]))).toBe(false);
    expect(withHint(answered([RIGHT])).hints).toBe(0);
  });
});

describe("a question's texts", () => {
  const numbers = { a: 2, b: 3, c: 4 };

  it("fills the hints shown so far", () => {
    expect(shownHints(addThenMultiply, numbers, NEW_QUESTION)).toEqual([]);
    const two = withHint(withHint(NEW_QUESTION));
    expect(shownHints(addThenMultiply, numbers, two)).toEqual([
      { line: [{ type: "text", text: "أي العمليتين نبدأ بها؟" }] },
      {
        line: [
          { type: "text", text: "اضرب " },
          {
            type: "math",
            tokens: [
              { type: "number", value: 3 },
              { type: "operator", operator: "×" },
              { type: "number", value: 4 },
            ],
          },
          { type: "text", text: " أولًا." },
        ],
      },
    ]);
  });

  it("fills a misconception's message, and gives none for no misconception", () => {
    expect(
      misconceptionMessage(addThenMultiply, numbers, "left-to-right"),
    ).toEqual({ line: [{ type: "text", text: "يبدو أنك جمعت أولًا." }] });
    expect(
      misconceptionMessage(addThenMultiply, numbers, undefined),
    ).toBeUndefined();
    expect(
      misconceptionMessage(addThenMultiply, numbers, "unknown"),
    ).toBeUndefined();
  });

  it("fills the worked solution, a line a step, with the answer", () => {
    const solution = workedSolution(addThenMultiply, numbers);
    expect(solution).toHaveLength(2);
    expect(solution[1]?.line).toContainEqual({
      type: "math",
      tokens: [
        { type: "number", value: 2 },
        { type: "operator", operator: "+" },
        { type: "number", value: 12 },
        { type: "operator", operator: "=" },
        { type: "number", value: 14 },
      ],
    });
  });
});

describe("the outcome, as the round reads it from the attempts", () => {
  type Step = "hint" | "right" | "wrong";

  it("agrees with the outcome the saved attempts give", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom<Step>("hint", "right", "wrong"), {
          maxLength: 8,
        }),
        (steps) => {
          let question = NEW_QUESTION;
          const attempts: {
            tryNumber: number;
            hintsBefore: number;
            correct: boolean;
          }[] = [];
          for (const step of steps) {
            if (questionOutcome(question) !== undefined) break;
            if (step === "hint") {
              question = withHint(question);
              continue;
            }
            attempts.push({
              tryNumber: question.tryNumber,
              hintsBefore: question.hints,
              correct: step === "right",
            });
            question = afterAnswer(
              question,
              step === "right" ? RIGHT : UNMATCHED,
            );
          }
          expect(questionOutcome(question)).toBe(outcomeOf(attempts));
        },
      ),
    );
  });
});

// ---------------------------------------------------------------------------
// Help when a question ends

let clock = 0;

/**
 * One question's attempts, a minute after the previous question's. Each try
 * is wrong, showing the misconception named, except a last try of null,
 * which is right.
 */
function question(...tries: (string | null)[]): PastAttempt[] {
  clock += 1;
  const itemKey = `00000000-0000-4000-8000-${String(clock).padStart(12, "0")}`;
  return tries.map((misconceptionId, i) => ({
    kind: "practice",
    ...SKILL,
    level: 1,
    itemKey,
    tryNumber: i + 1,
    hintsBefore: 0,
    correct: misconceptionId === null && i === tries.length - 1,
    misconceptionId,
    answeredAt: new Date(Date.UTC(2026, 11, 15, 10, clock, i)).toISOString(),
  }));
}

const keyOf = (attempts: readonly PastAttempt[]) => attempts[0]!.itemKey;

describe("repeatedMisconceptions", () => {
  it("finds a misconception shown on 2 of the last 5 questions, at the second", () => {
    expect([REPEAT_TIMES, REPEAT_WITHIN]).toEqual([2, 5]);
    const first = question("added-instead", null);
    const second = question("added-instead", null);
    expect(repeatedMisconceptions(first, SKILL, keyOf(first))).toEqual([]);
    expect(
      repeatedMisconceptions([...first, ...second], SKILL, keyOf(second)),
    ).toEqual(["added-instead"]);
  });

  it("counts two wrong tries at one question once", () => {
    const one = question("added-instead", "added-instead");
    expect(repeatedMisconceptions(one, SKILL, keyOf(one))).toEqual([]);
  });

  it("looks back over 5 questions only, the one that ended included", () => {
    const first = question("added-instead", null);
    const between = [question(null), question(null), question(null)];
    const inside = question("added-instead", null);
    const attempts = [...first, ...between.flat(), ...inside];
    expect(repeatedMisconceptions(attempts, SKILL, keyOf(inside))).toEqual([
      "added-instead",
    ]);

    // Now first is the 6th question from the end.
    const fifth = question(null);
    const outside = question("added-instead", null);
    const later = [...first, ...between.flat(), ...fifth, ...outside];
    expect(repeatedMisconceptions(later, SKILL, keyOf(outside))).toEqual([]);
  });

  it("suggests only what the question that ended showed", () => {
    const first = question("added-instead", null);
    const second = question("added-instead", null);
    const third = question(null);
    const attempts = [...first, ...second, ...third];
    expect(repeatedMisconceptions(attempts, SKILL, keyOf(third))).toEqual([]);
  });

  it("counts reviews of the skill, but not the diagnostic or other skills", () => {
    const review = question("added-instead", null).map((a) => ({
      ...a,
      kind: "suggested-review" as const,
    }));
    const diagnostic = question("added-instead").map((a) => ({
      ...a,
      kind: "diagnostic" as const,
    }));
    const other = question("added-instead").map((a) => ({
      ...a,
      skill: "with-brackets",
    }));
    const ended = question("added-instead", null);
    expect(
      repeatedMisconceptions([...review, ...ended], SKILL, keyOf(ended)),
    ).toEqual(["added-instead"]);
    expect(
      repeatedMisconceptions(
        [...diagnostic, ...other, ...ended],
        SKILL,
        keyOf(ended),
      ),
    ).toEqual([]);
  });

  it("finds nothing for a question not among the student's attempts", () => {
    const first = question("added-instead", null);
    expect(repeatedMisconceptions(first, SKILL, "unknown")).toEqual([]);
  });
});

describe("reviewSuggestion", () => {
  const library = [
    { id: "added-instead", review: ["multiply"] },
    { id: "left-to-right", review: [] },
    { id: "multiplied-wrong", review: ["multiply", "without-brackets"] },
  ];
  const twice = (id: string) => {
    const first = question(id, null);
    const second = question(id, null);
    return { attempts: [...first, ...second], itemKey: keyOf(second) };
  };

  it("suggests the skills a repeated misconception's entry names", () => {
    expect(
      reviewSuggestion({
        ...twice("added-instead"),
        skill: SKILL,
        library,
        suggested: [],
      }),
    ).toEqual({ skills: ["multiply"], misconceptions: ["added-instead"] });
  });

  it("suggests nothing for an entry with no skill to review", () => {
    expect(
      reviewSuggestion({
        ...twice("left-to-right"),
        skill: SKILL,
        library,
        suggested: [],
      }),
    ).toBeUndefined();
  });

  it("leaves out the skill being practised", () => {
    expect(
      reviewSuggestion({
        ...twice("multiplied-wrong"),
        skill: SKILL,
        library,
        suggested: [],
      }),
    ).toEqual({ skills: ["multiply"], misconceptions: ["multiplied-wrong"] });
  });

  it("suggests a misconception once a round", () => {
    expect(
      reviewSuggestion({
        ...twice("added-instead"),
        skill: SKILL,
        library,
        suggested: ["added-instead"],
      }),
    ).toBeUndefined();
  });

  it("suggests nothing before the misconception repeats", () => {
    const once = question("added-instead", null);
    expect(
      reviewSuggestion({
        attempts: once,
        itemKey: keyOf(once),
        skill: SKILL,
        library,
        suggested: [],
      }),
    ).toBeUndefined();
  });

  it("suggests nothing for a misconception missing from the library", () => {
    expect(
      reviewSuggestion({
        ...twice("added-instead"),
        skill: SKILL,
        library: [],
        suggested: [],
      }),
    ).toBeUndefined();
  });
});

describe("offersAnotherWay", () => {
  const finallyWrong = answered([UNMATCHED, UNMATCHED]);

  it("offers it when a question at level 1 ends finally wrong, in a skill that has one", () => {
    expect(offersAnotherWay(finallyWrong, 1, true)).toBe(true);
  });

  it("doesn't offer it without one, above level 1, or for another ending", () => {
    expect(offersAnotherWay(finallyWrong, 1, false)).toBe(false);
    expect(offersAnotherWay(finallyWrong, 2, true)).toBe(false);
    expect(offersAnotherWay(answered([ADDED, RIGHT]), 1, true)).toBe(false);
    expect(offersAnotherWay(answered([UNMATCHED]), 1, true)).toBe(false);
  });
});
