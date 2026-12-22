import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { attemptSchema } from "./attempt";
import { generateItem, type Item, type ItemTemplate, type Level } from "./item";
import {
  afterItem,
  attemptFor,
  chooseItem,
  cleanCount,
  roundVerdict,
  FIRST_STATE,
  levelFromAttempts,
  type Outcome,
  outcomeOf,
  type PastAttempt,
  ROUND_LENGTH,
  sameItem,
  type SkillPlace,
  STEP_UP_AFTER,
} from "./practice-round";
import { MAX_SEED } from "./rng";

const SKILL: SkillPlace = {
  curriculum: "palestine",
  subject: "math",
  grade: 7,
  unit: "order-of-operations",
  skill: "multiply",
};

/** A template asking for `a × 2`, with `a` from 1 to `max`. */
function template(id: string, level: Level, max = 99): ItemTemplate {
  return {
    id,
    version: 1,
    level,
    reviewed: true,
    kind: "number",
    ranges: { a: [1, max] },
    generate: (random) => ({ a: random.int(1, max) }),
    answerOf: ({ a }) => (a as number) * 2,
    question: "ما ناتج `{a} × 2`؟",
    misconceptions: [],
    hints: ["فكّر في الضرب.", "اجمع `{a}` إلى نفسه."],
    solution: ["`{a} × 2 = {answer}`"],
  } as ItemTemplate;
}

/** Seeds 1, 2, 3… (back to 0 after the last), so a test's draws are known. */
function counting(start = 1): () => number {
  let next = start;
  return () => {
    const seed = next;
    next = seed === MAX_SEED ? 0 : seed + 1;
    return seed;
  };
}

let clock = 0;

/** One item's attempts, answered one second after the previous item's. */
function item(
  outcome: Outcome | "unfinished",
  level: Level,
  change: Partial<PastAttempt> = {},
): PastAttempt[] {
  clock += 1;
  const itemKey = `00000000-0000-4000-8000-${String(clock).padStart(12, "0")}`;
  const base: PastAttempt = {
    kind: "practice",
    ...SKILL,
    level,
    itemKey,
    tryNumber: 1,
    hintsBefore: 0,
    correct: true,
    misconceptionId: null,
    answeredAt: new Date(Date.UTC(2026, 11, 13, 10, 0, clock)).toISOString(),
    ...change,
  };
  switch (outcome) {
    case "clean":
      return [base];
    case "helped":
      return [base, { ...base, tryNumber: 2 }].map((a, i) =>
        i === 0 ? { ...a, correct: false } : a,
      );
    case "wrong":
      return [
        { ...base, correct: false },
        { ...base, tryNumber: 2, correct: false },
      ];
    case "unfinished":
      return [{ ...base, correct: false }];
  }
}

describe("a round", () => {
  it("has 5 questions, and 2 clean items move up", () => {
    expect(ROUND_LENGTH).toBe(5);
    expect(STEP_UP_AFTER).toBe(2);
  });
});

describe("afterItem", () => {
  it("moves up after exactly 2 clean items in a row, not 1", () => {
    const one = afterItem(FIRST_STATE, "clean", 3);
    expect(one).toEqual({ level: 1, run: 1 });
    expect(afterItem(one, "clean", 3)).toEqual({ level: 2, run: 0 });
  });

  it("keeps the level after a helped item, and starts the run again", () => {
    const one = afterItem(FIRST_STATE, "clean", 3);
    const helped = afterItem(one, "helped", 3);
    expect(helped).toEqual({ level: 1, run: 0 });
    expect(afterItem(helped, "clean", 3)).toEqual({ level: 1, run: 1 });
  });

  it("moves down one level after an item finally wrong", () => {
    expect(afterItem({ level: 3, run: 1 }, "wrong", 3)).toEqual({
      level: 2,
      run: 0,
    });
  });

  it("never goes below level 1", () => {
    expect(afterItem({ level: 1, run: 1 }, "wrong", 3)).toEqual({
      level: 1,
      run: 0,
    });
  });

  it("never goes above the skill's top level", () => {
    expect(afterItem({ level: 2, run: 1 }, "clean", 2)).toEqual({
      level: 2,
      run: 0,
    });
    expect(afterItem({ level: 1, run: 1 }, "clean", 1)).toEqual({
      level: 1,
      run: 0,
    });
  });

  it("stays within 1 and the top level for any outcomes", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<Level>(1, 2, 3),
        fc.array(fc.constantFrom<Outcome>("clean", "helped", "wrong")),
        (top, outcomes) => {
          let state = FIRST_STATE;
          for (const outcome of outcomes) {
            state = afterItem(state, outcome, top);
            expect(state.level).toBeGreaterThanOrEqual(1);
            expect(state.level).toBeLessThanOrEqual(top);
            expect(state.run).toBeLessThan(STEP_UP_AFTER);
          }
        },
      ),
    );
  });
});

describe("outcomeOf", () => {
  const attempt = (
    tryNumber: number,
    hintsBefore: number,
    correct: boolean,
  ) => ({
    tryNumber,
    hintsBefore,
    correct,
  });

  it("is clean when right on the first try without a hint", () => {
    expect(outcomeOf([attempt(1, 0, true)])).toBe("clean");
  });

  it("is helped when right after a hint, or on the second try", () => {
    expect(outcomeOf([attempt(1, 1, true)])).toBe("helped");
    expect(outcomeOf([attempt(1, 0, false), attempt(2, 0, true)])).toBe(
      "helped",
    );
  });

  it("is wrong when both tries are wrong", () => {
    expect(outcomeOf([attempt(1, 0, false), attempt(2, 2, false)])).toBe(
      "wrong",
    );
  });

  it("hasn't ended after one wrong try", () => {
    expect(outcomeOf([attempt(1, 0, false)])).toBeUndefined();
    expect(outcomeOf([])).toBeUndefined();
  });
});

describe("levelFromAttempts", () => {
  it("starts a student new to the skill at level 1", () => {
    expect(levelFromAttempts([], SKILL, 3)).toEqual(FIRST_STATE);
  });

  it("starts at the level last reached, with the run carried over", () => {
    const attempts = [
      ...item("clean", 1),
      ...item("clean", 1), // up to 2
      ...item("wrong", 2), // down to 1
      ...item("clean", 1),
    ];
    expect(levelFromAttempts(attempts, SKILL, 3)).toEqual({ level: 1, run: 1 });
  });

  it("orders items by when they were answered, not as stored", () => {
    const attempts = [
      ...item("clean", 1),
      ...item("clean", 1),
      ...item("wrong", 2),
    ];
    expect(levelFromAttempts(attempts.reverse(), SKILL, 3)).toEqual({
      level: 1,
      run: 0,
    });
  });

  it("skips an item the student left after one wrong try", () => {
    const attempts = [
      ...item("clean", 1),
      ...item("unfinished", 1),
      ...item("clean", 1),
    ];
    expect(levelFromAttempts(attempts, SKILL, 3)).toEqual({ level: 2, run: 0 });
  });

  it("ignores diagnostic attempts and other skills", () => {
    const attempts = [
      ...item("clean", 1, { kind: "diagnostic" }),
      ...item("clean", 1, { skill: "add" }),
      ...item("clean", 1, { unit: "integers" }),
      ...item("clean", 1, { grade: 6 }),
      ...item("clean", 1),
    ];
    expect(levelFromAttempts(attempts, SKILL, 3)).toEqual({ level: 1, run: 1 });
  });

  it("counts suggested reviews and reviews like practice", () => {
    const attempts = [
      ...item("clean", 1, { kind: "suggested-review" }),
      ...item("clean", 1, { kind: "review" }),
    ];
    expect(levelFromAttempts(attempts, SKILL, 3)).toEqual({ level: 2, run: 0 });
  });

  it("follows an item's own level when the content changed", () => {
    // Level 3 was reached when the skill had 3 levels.
    const attempts = [...item("clean", 3)];
    expect(levelFromAttempts(attempts, SKILL, 3)).toEqual({ level: 3, run: 1 });
    // The skill now stops at level 2.
    expect(levelFromAttempts(attempts, SKILL, 2)).toEqual({ level: 2, run: 1 });
  });
});

describe("chooseItem", () => {
  const templates = [
    template("easy", 1),
    template("medium-a", 2),
    template("medium-b", 2),
    template("hard", 3),
  ];

  it("takes a template at the student's level", () => {
    for (let start = 0; start < 50; start++) {
      const item = chooseItem(templates, 2, [], counting(start));
      expect(item.level).toBe(2);
      expect(["medium-a", "medium-b"]).toContain(item.templateId);
    }
  });

  it("takes the nearest level below when the level has no template", () => {
    const item = chooseItem([template("easy", 1)], 3, [], counting());
    expect(item.templateId).toBe("easy");
  });

  it("never gives a round the same question twice when it can avoid it", () => {
    // Fixed seeds, not random ones: with only 6 questions, a rare run of
    // seeds can make every draw meet a question the round had (tested below).
    for (let start = 0; start < 1000; start++) {
      const seeds = counting(start);
      const had: Item[] = [];
      for (let i = 0; i < ROUND_LENGTH; i++) {
        const next = chooseItem([template("few", 1, 6)], 1, had, seeds);
        expect(had.some((h) => sameItem(h, next))).toBe(false);
        had.push(next);
      }
    }
  });

  it("repeats a question once the round had every one the template has", () => {
    const few = template("few", 1, 6);
    const all: Item[] = [];
    for (let seed = 0; all.length < 6; seed++) {
      const item = generateItem(few, seed);
      if (!all.some((h) => sameItem(h, item))) all.push(item);
    }
    const next = chooseItem([few], 1, all, counting());
    expect(all.some((h) => sameItem(h, next))).toBe(true);
  });

  it("repeats a question when the template has no other", () => {
    const only = [template("one", 1, 1)];
    const first = chooseItem(only, 1, [], counting());
    const second = chooseItem(only, 1, [first], counting(100));
    expect(sameItem(first, second)).toBe(true);
  });

  it("gives a failing seed's draw another seed", () => {
    const flaky = {
      ...template("flaky", 1),
      generate: (random: { int(min: number, max: number): number }) => ({
        a: random.int(0, 1) === 0 ? 0 : 5, // 0 is outside the range
      }),
    } as ItemTemplate;
    const item = chooseItem([flaky], 1, [], counting());
    expect(item.numbers).toEqual({ a: 5 });
  });

  it("fails when no question can be made", () => {
    const broken = {
      ...template("broken", 1),
      generate: () => ({ a: 0 }),
    } as ItemTemplate;
    expect(() => chooseItem([broken], 1, [], counting())).toThrow(
      "No question could be made",
    );
    expect(() => chooseItem([], 1, [], counting())).toThrow("no templates");
  });
});

describe("sameItem", () => {
  const item = chooseItem([template("t", 1)], 1, [], counting());

  it("matches the same template with the same numbers", () => {
    const again: Item = { ...item, seed: item.seed + 1 };
    expect(sameItem(item, again)).toBe(true);
  });

  it("tells apart other numbers or another template", () => {
    expect(sameItem(item, { ...item, numbers: { a: -1 } })).toBe(false);
    expect(sameItem(item, { ...item, numbers: { a: 1, b: 2 } })).toBe(false);
    expect(sameItem(item, { ...item, templateId: "u" })).toBe(false);
  });
});

describe("attemptFor", () => {
  const item = chooseItem([template("double", 2)], 2, [], counting(42));
  const base = {
    id: "0b6f1c1e-3a7d-4c55-9f0e-2d8a4b6c7e91",
    studentId: "student-1",
    kind: "practice" as const,
    skill: SKILL,
    contentVersion: "0123456789abcdef",
    item,
    itemKey: "7d4e2a90-1b3c-4f5d-8e6a-9c0b1d2e3f40",
    tryNumber: 2,
    hintsBefore: 0,
    answeredAt: "2026-12-13T10:00:00.000Z",
  };

  it("records the item, the try and the answer, as the schema wants", () => {
    const attempt = attemptFor({
      ...base,
      answer: -7,
      checked: { correct: false, misconception: { id: "halved" } },
    });
    expect(attemptSchema.parse(attempt)).toEqual({
      id: base.id,
      studentId: "student-1",
      kind: "practice",
      curriculum: "palestine",
      subject: "math",
      grade: 7,
      unit: "order-of-operations",
      contentVersion: "0123456789abcdef",
      skill: "multiply",
      templateId: "double",
      templateVersion: 1,
      level: 2,
      seed: 43,
      numbers: item.numbers,
      itemKey: base.itemKey,
      tryNumber: 2,
      hintsBefore: 0,
      answer: "-7",
      correct: false,
      misconceptionId: "halved",
      ambiguousMisconceptionIds: [],
      answeredAt: base.answeredAt,
    });
  });

  it("records a suggested review's kind", () => {
    const attempt = attemptFor({
      ...base,
      kind: "suggested-review",
      answer: 4,
      checked: { correct: true },
    });
    expect(attempt.kind).toBe("suggested-review");
  });

  it("records the misconceptions an ambiguous answer matched, and none as its own", () => {
    const attempt = attemptFor({
      ...base,
      answer: 5,
      checked: { correct: false, ambiguous: ["halved", "doubled"] },
    });
    expect(attemptSchema.parse(attempt)).toMatchObject({
      misconceptionId: null,
      ambiguousMisconceptionIds: ["halved", "doubled"],
    });
  });

  it("records no misconception for a right answer, or an unknown wrong one", () => {
    const right = attemptFor({
      ...base,
      answer: 4,
      checked: { correct: true },
    });
    expect(right).toMatchObject({ correct: true, misconceptionId: null });
    const unknown = attemptFor({
      ...base,
      answer: 5,
      checked: { correct: false },
    });
    expect(unknown).toMatchObject({ correct: false, misconceptionId: null });
  });
});

describe("cleanCount", () => {
  it("counts the items right on the first try without a hint", () => {
    expect(cleanCount(["clean", "helped", "wrong", "clean"])).toBe(2);
    expect(cleanCount([])).toBe(0);
  });
});

describe("roundVerdict", () => {
  it("is all at 5 clean items, most at 3 or 4, few below", () => {
    expect([5, 4, 3, 2, 1, 0].map(roundVerdict)).toEqual([
      "all",
      "most",
      "most",
      "few",
      "few",
      "few",
    ]);
  });
});
