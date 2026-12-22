import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { DIDNT_KNOW } from "./answer";
import { attemptSchema } from "./attempt";
import { MAX_DIAGNOSTIC_SKILLS } from "./content";
import {
  type Diagnostic,
  diagnosticAttempt,
  type DiagnosticAttempt,
  diagnosticItem,
  diagnosticListProblems,
  diagnosticOf,
  diagnosticStage,
  type DiagnosticUnit,
  QUESTIONS_PER_SKILL,
  unitToWelcome,
} from "./diagnostic";
import type { ItemTemplate, Level } from "./item";
import { sameItem } from "./practice-round";
import { createRandom } from "./rng";
import { dependsOn, type SkillNode } from "./skill-map";

const PLACE = { curriculum: "sample", subject: "math", grade: 7, unit: "demo" };

const skill = (id: string, ...prerequisites: string[]): SkillNode => ({
  id,
  prerequisites,
});

/**
 * An invented unit: three prerequisite skills, then ten that build on them,
 * six of which the diagnostic tests first.
 */
const UNIT: DiagnosticUnit = {
  ...PLACE,
  skills: [
    skill("p1"),
    skill("p2"),
    skill("p3"),
    skill("a", "p3"),
    skill("b", "a"),
    skill("c", "p1", "a"),
    skill("d", "b"),
    skill("e", "p2", "a"),
    skill("f", "e", "d"),
    skill("g", "b", "f"),
    skill("h", "g"),
    skill("i", "b", "e"),
    skill("j", "i"),
  ],
  diagnostic: ["a", "c", "d", "f", "g", "i"],
};

const START = Date.UTC(2026, 11, 22, 10);

/** A diagnostic answer, given `second` seconds after the first. */
function answer(
  skillId: string,
  correct: boolean,
  second: number,
  change: Partial<DiagnosticAttempt> = {},
): DiagnosticAttempt {
  return {
    ...PLACE,
    id: `${skillId}-${second}`,
    kind: "diagnostic",
    skill: skillId,
    templateId: "t",
    numbers: { a: second },
    correct,
    answeredAt: new Date(START + second * 1000).toISOString(),
    ...change,
  };
}

/** Both answers on each skill, in order, with this many of them right. */
function answers(...scores: [skill: string, right: number][]) {
  return scores.flatMap(([id, right], i) =>
    Array.from({ length: QUESTIONS_PER_SKILL }, (_, question) =>
      answer(id, question < right, i * QUESTIONS_PER_SKILL + question),
    ),
  );
}

/**
 * Takes a unit's diagnostic to its end, one answer at a time, worked out from
 * the attempts at each step as the app does.
 */
function take(
  unit: DiagnosticUnit,
  isRight: (skill: string, question: number) => boolean,
): { asked: string[]; end: Diagnostic } {
  const attempts: DiagnosticAttempt[] = [];
  const asked: string[] = [];
  for (;;) {
    const now = diagnosticOf(unit, attempts);
    if (now.next === undefined) return { asked, end: now };
    if (attempts.length > 100) throw new Error("The diagnostic never ends");
    const question = attempts.filter((a) => a.skill === now.next).length;
    if (question === 0) asked.push(now.next);
    attempts.push(
      answer(now.next, isRight(now.next, question), attempts.length),
    );
  }
}

/** A student who knows some skills, and never slips or guesses right. */
const knowing = (known: (skill: string) => boolean) => (id: string) =>
  known(id);

describe("diagnosticOf", () => {
  it("starts with the first listed skill", () => {
    expect(diagnosticOf(UNIT, [])).toEqual({
      answered: 0,
      next: "a",
      results: new Map(),
      assumed: new Set(),
    });
  });

  it("asks a skill's second question before going on", () => {
    const one = diagnosticOf(UNIT, [answer("a", true, 0)]);
    expect(one).toMatchObject({ answered: 1, next: "a" });
    expect(one.results.size).toBe(0);
  });

  it("says a skill is passed, uncertain or where to start, by its right answers", () => {
    const { results } = diagnosticOf(
      UNIT,
      answers(["a", 2], ["c", 1], ["d", 0]),
    );
    expect([...results]).toEqual([
      ["a", "passed"],
      ["c", "uncertain"],
      ["d", "start-here"],
    ]);
  });

  it("asks nothing more of a student who gets everything right", () => {
    const { asked, end } = take(UNIT, () => true);
    expect(asked).toEqual(UNIT.diagnostic);
    expect(end.answered).toBe(12);
    expect([...end.assumed]).toEqual(["p1", "p2", "p3", "b", "e"]);
  });

  it("stops early for a student new to the unit, then tests what it needs", () => {
    const { asked, end } = take(
      UNIT,
      knowing((id) => id.startsWith("p")),
    );
    expect(asked).toEqual(["a", "p3"]);
    expect(end).toMatchObject({ answered: 4, start: "a" });
  });

  it("goes on past an uncertain skill, and tests its prerequisites", () => {
    // "d" is uncertain; "b", which it needs, is assumed once "i" is passed.
    const uncertain = (id: string) => (_: string, question: number) =>
      _ !== id || question === 0;
    expect(take(UNIT, uncertain("d")).asked).toEqual(UNIT.diagnostic);
    // Nothing passed builds on "p1" but "c" itself.
    const { asked, end } = take(UNIT, uncertain("c"));
    expect(asked).toEqual([...UNIT.diagnostic, "p1"]);
    expect(end.start).toBe("c");
  });

  it("tests only the direct prerequisites of the listed skills", () => {
    // "f" fails, so "e" is tested; "e" fails too, but "p2" isn't tested.
    const { asked } = take(
      UNIT,
      knowing((id) => !["p2", "e", "f", "i"].includes(id)),
    );
    expect(asked).toContain("e");
    expect(asked).not.toContain("p2");
  });

  it("stops at the most skills it tests", () => {
    const chain: DiagnosticUnit = {
      ...PLACE,
      skills: Array.from({ length: 8 }, (_, i) => [
        skill(`p${i}`),
        skill(`s${i}`, `p${i}`),
      ]).flat(),
      diagnostic: Array.from({ length: 6 }, (_, i) => `s${i}`),
    };
    const { asked, end } = take(chain, () => false);
    expect(asked).toEqual([...chain.diagnostic, "p0", "p1"]);
    expect(asked).toHaveLength(MAX_DIAGNOSTIC_SKILLS);
    expect(end.start).toBe("p0");
  });

  it("goes on from the answers saved, in whatever order they're read", () => {
    const saved = answers(["a", 2], ["c", 1]);
    const now = diagnosticOf(UNIT, [...saved, answer("d", true, 9)].reverse());
    expect(now).toMatchObject({ answered: 5, next: "d" });
    expect(now.start).toBeUndefined();
  });

  it("counts a skill's first two answers, when two phones asked more", () => {
    const now = diagnosticOf(UNIT, [
      answer("a", false, 30),
      answer("a", true, 0),
      answer("a", true, 1),
      answer("a", false, 40),
    ]);
    expect(now.results.get("a")).toBe("passed");
    expect(now.answered).toBe(2);
  });

  it("counts the same answers in any order, when some were given at one moment", () => {
    const attempts = [
      answer("a", true, 0),
      answer("a", true, 1, { id: "x" }),
      answer("a", false, 1, { id: "y" }),
    ];
    for (const read of [attempts, attempts.toReversed()]) {
      expect(diagnosticOf(UNIT, read).results.get("a")).toBe("passed");
    }
  });

  it("asks a begun skill's second question, though a skill passed elsewhere needs it", () => {
    // One phone saw "c" fail and began "p1"; another had passed "c" earlier.
    const now = diagnosticOf(UNIT, [
      ...answers(["a", 2], ["c", 2]),
      answer("p1", false, 50),
    ]);
    expect(now.assumed.has("p1")).toBe(false);
    expect(now.next).toBe("p1");
  });

  it("asks no ninth skill when another phone's answers reopen a listed one", () => {
    const unit: DiagnosticUnit = {
      ...PLACE,
      skills: [
        skill("p"),
        skill("s0", "p"),
        skill("s1", "s0"),
        ...Array.from({ length: 6 }, (_, i) => skill(`s${i + 2}`)),
      ],
      diagnostic: Array.from({ length: 8 }, (_, i) => `s${i}`),
    };
    // "s0" went wrong here, so "s1" was left out and "p" tested instead.
    const { asked } = take(unit, (id) => id !== "s0");
    expect(asked).toEqual(["s0", "s2", "s3", "s4", "s5", "s6", "s7", "p"]);
    // The other phone's earlier answers pass "s0", so "s1" could be tested.
    const merged = diagnosticOf(
      unit,
      asked.flatMap((id, i) => [answer(id, true, i), answer(id, true, i + 20)]),
    );
    expect(merged.results.size).toBe(MAX_DIAGNOSTIC_SKILLS);
    expect(merged.next).toBeUndefined();
    expect(merged.start).toBe("s1");
  });

  it.each<[string, Partial<DiagnosticAttempt>]>([
    ["practice", { kind: "practice" }],
    ["another unit", { unit: "other" }],
    ["another grade", { grade: 8 }],
    ["another subject", { subject: "science" }],
    ["another curriculum", { curriculum: "other" }],
  ])("ignores the answers of %s", (_, change) => {
    const others = [answer("a", true, 0, change), answer("a", true, 1, change)];
    expect(diagnosticOf(UNIT, others)).toEqual(diagnosticOf(UNIT, []));
  });
});

describe("diagnosticStage", () => {
  it("follows the student from the first question to the last", () => {
    expect(diagnosticStage(UNIT, [])).toBe("new");
    expect(diagnosticStage(UNIT, [answer("a", false, 0)])).toBe("begun");
    // Every other listed skill builds on a, so only what a needs is left.
    expect(diagnosticStage(UNIT, answers(["a", 0]))).toBe("begun");
    expect(diagnosticStage(UNIT, answers(["a", 0], ["p3", 2]))).toBe(
      "finished",
    );
  });

  it("is none for a unit that lists no skills", () => {
    expect(diagnosticStage({ ...UNIT, diagnostic: [] }, [])).toBe("none");
  });
});

describe("unitToWelcome", () => {
  const plain = { ...UNIT, unit: "plain", diagnostic: [] };
  const later = { ...UNIT, unit: "later" };

  it("is the first unit with a diagnostic", () => {
    expect(unitToWelcome([plain, UNIT, later], [])).toBe(UNIT);
    expect(unitToWelcome([plain], [])).toBeUndefined();
    expect(unitToWelcome([], [])).toBeUndefined();
  });

  it("is none once a question of any of the units is answered", () => {
    expect(
      unitToWelcome([UNIT, later], [answer("a", true, 0)]),
    ).toBeUndefined();
    expect(
      unitToWelcome([UNIT, later], [answer("a", true, 0, { unit: "later" })]),
    ).toBeUndefined();
  });

  it("isn't changed by practice or by another subject's answers", () => {
    const others = [
      answer("a", true, 0, { kind: "practice" }),
      answer("a", true, 1, { subject: "science" }),
    ];
    expect(unitToWelcome([UNIT, later], others)).toBe(UNIT);
  });
});

describe("where to start", () => {
  // A student who lacks one skill, and so every skill that builds on it.
  it.each([
    ["p1", "p1"],
    // Only "e", which "f" needs, is tested; what "e" needs isn't.
    ["p2", "e"],
    ["p3", "p3"],
    ["a", "a"],
    ["b", "b"],
    ["c", "c"],
    ["d", "d"],
    ["e", "e"],
    ["f", "f"],
    ["g", "g"],
    ["i", "i"],
    ["j", "j"],
  ])("sends a student who lacks %s to %s", (gap, start) => {
    const lacks = (id: string) => id === gap || dependsOn(UNIT.skills, id, gap);
    expect(
      take(
        UNIT,
        knowing((id) => !lacks(id)),
      ).end.start,
    ).toBe(start);
  });

  it("doesn't send a strong student back to a skill that merely wasn't tested", () => {
    // "h" comes first, but "i", after it, was passed.
    expect(take(UNIT, () => true).end.start).toBe("j");
  });

  it("goes back to such a skill when nothing after the last passed is left", () => {
    // Nothing passed builds on "p1", "c" or "h"; "p1" is the earliest.
    const unit = { ...UNIT, diagnostic: ["g", "j"] };
    expect(take(unit, () => true).end.start).toBe("p1");
  });

  it("is nowhere when every skill is passed or assumed", () => {
    const unit = {
      ...UNIT,
      skills: UNIT.skills.filter(({ id }) => id !== "h" && id !== "j"),
    };
    const { end } = take(unit, () => true);
    expect(end.next).toBeUndefined();
    expect(end).not.toHaveProperty("start");
  });

  it("puts a skill that's needed first, even in a unit that lists it later", () => {
    const unit: DiagnosticUnit = {
      ...PLACE,
      skills: [skill("later", "needed"), skill("needed")],
      diagnostic: ["later"],
    };
    expect(take(unit, () => false).end.start).toBe("needed");
  });
});

/** Every way a unit's diagnostic can go, by how many answers are right. */
function* everyWay(
  unit: DiagnosticUnit,
  scores: [string, number][] = [],
): Generator<{ scores: [string, number][]; end: Diagnostic }> {
  const now = diagnosticOf(unit, answers(...scores));
  if (now.next === undefined) {
    yield { scores, end: now };
    return;
  }
  for (let right = 0; right <= QUESTIONS_PER_SKILL; right++) {
    yield* everyWay(unit, [...scores, [now.next, right]]);
  }
}

/** What must hold however a diagnostic went. */
function expectSound(
  unit: DiagnosticUnit,
  scores: readonly [string, number][],
  end: Diagnostic,
) {
  const { skills } = unit;
  const asked = scores.map(([id]) => id);
  expect(asked.length).toBeLessThanOrEqual(MAX_DIAGNOSTIC_SKILLS);
  expect(new Set(asked).size).toBe(asked.length);
  expect(end.answered).toBe(asked.length * QUESTIONS_PER_SKILL);

  // Nothing is asked once a skill it builds on went wholly wrong.
  scores.forEach(([id], i) => {
    for (const [earlier, right] of scores.slice(0, i)) {
      if (right === 0) expect(dependsOn(skills, id, earlier)).toBe(false);
    }
  });

  for (const id of end.assumed) expect(asked).not.toContain(id);

  const known = (id: string) =>
    end.results.get(id) === "passed" || end.assumed.has(id);
  const weak = skills.filter(({ id }) => asked.includes(id) && !known(id));
  if (weak.length > 0) {
    expect(end.start).toBe(weak[0]!.id);
  } else if (end.start === undefined) {
    expect(skills.every(({ id }) => known(id))).toBe(true);
  } else {
    // Something new, which the student is ready for.
    expect(known(end.start)).toBe(false);
    const start = skills.find(({ id }) => id === end.start)!;
    expect(start.prerequisites.every(known)).toBe(true);
  }
}

describe("every way a diagnostic can go", () => {
  it("holds the rules for the invented unit", () => {
    let ways = 0;
    let longest = 0;
    for (const { scores, end } of everyWay(UNIT)) {
      expectSound(UNIT, scores, end);
      ways += 1;
      longest = Math.max(longest, end.answered);
    }
    expect(ways).toBeGreaterThan(100);
    expect(longest).toBe(MAX_DIAGNOSTIC_SKILLS * QUESTIONS_PER_SKILL);
  });

  /** Units of up to 14 skills, each after those it needs. */
  const units = fc
    .integer({ min: 1, max: 14 })
    .chain((size) =>
      fc.record({
        needs: fc.tuple(
          ...Array.from({ length: size }, (_, i) =>
            i === 0
              ? fc.constant<number[]>([])
              : fc.uniqueArray(fc.nat({ max: i - 1 }), { maxLength: 3 }),
          ),
        ),
        listed: fc.uniqueArray(fc.nat({ max: size - 1 }), {
          minLength: 1,
          maxLength: MAX_DIAGNOSTIC_SKILLS,
        }),
      }),
    )
    .map(({ needs, listed }): DiagnosticUnit => ({
      ...PLACE,
      skills: needs.map((n, i) => skill(`s${i}`, ...n.map((p) => `s${p}`))),
      diagnostic: listed.sort((a, b) => a - b).map((i) => `s${i}`),
    }));

  it("ends soundly from any saved answers, such as two phones' put together", () => {
    // Answers to any skills, many at the same moment.
    const saved = fc.array(
      fc.record({
        skill: fc.nat({ max: 13 }),
        correct: fc.boolean(),
        second: fc.nat({ max: 5 }),
      }),
      { maxLength: 24 },
    );
    fc.assert(
      fc.property(units, saved, fc.boolean(), (unit, history, isRight) => {
        const attempts = history.map(({ skill: s, correct, second }, i) =>
          answer(`s${s}`, correct, second, { id: `id-${i}` }),
        );
        const from = diagnosticOf(unit, attempts);
        expect(diagnosticOf(unit, attempts.toReversed())).toEqual(from);

        let now = from;
        while (now.next !== undefined) {
          expect(now.results.size).toBeLessThan(MAX_DIAGNOSTIC_SKILLS);
          attempts.push(
            answer(now.next, isRight, 10 + attempts.length, {
              id: `id-${attempts.length}`,
            }),
          );
          now = diagnosticOf(unit, attempts);
        }
        for (const id of now.assumed) {
          expect(attempts.some((a) => a.skill === id)).toBe(false);
        }
        const known = (id: string) =>
          now.results.get(id) === "passed" || now.assumed.has(id);
        if (now.start === undefined) {
          expect(unit.skills.every(({ id }) => known(id))).toBe(true);
        } else {
          expect(known(now.start)).toBe(false);
        }
      }),
      { numRuns: 500 },
    );
  });

  it("holds the rules for any unit whose skills follow those they need", () => {
    const rights = fc.infiniteStream(fc.nat({ max: QUESTIONS_PER_SKILL }));

    fc.assert(
      fc.property(units, rights, (unit, stream) => {
        const scores: [string, number][] = [];
        let now = diagnosticOf(unit, []);
        while (now.next !== undefined) {
          expect(scores.length).toBeLessThan(MAX_DIAGNOSTIC_SKILLS);
          scores.push([now.next, stream.next().value]);
          now = diagnosticOf(unit, answers(...scores));
        }
        expectSound(unit, scores, now);
      }),
    );
  });
});

describe("simulated students", () => {
  // How often, in 100 answers, a student slips on a skill they know, and
  // guesses right on one they don't: assumed, not measured with students.
  const SLIP = 10;
  const GUESS = 15;
  const STUDENTS = 4000;

  // A start that's too early costs a round of easy practice; one that's too
  // late meets a student with what they aren't ready for. So the rules prefer
  // the first: a slip can send a student back, and few start late.
  it("rarely passes a skill they lack, or starts them after it", () => {
    const random = createRandom(2026);
    const ids = UNIT.skills.map(({ id }) => id);
    // The gaps the diagnostic can find: "h" isn't tested, nor needed by any
    // skill that is.
    const gaps = ids.filter((id) => id !== "h");
    let unknownTested = 0;
    let passedByLuck = 0;
    let startedAfter = 0;
    let startedOnUnknown = 0;

    for (let student = 0; student < STUDENTS; student++) {
      const gap = random.pick(gaps);
      const lacks = (id: string) =>
        id === gap || dependsOn(UNIT.skills, id, gap);
      const { end } = take(UNIT, (id) =>
        lacks(id) ? random.int(1, 100) <= GUESS : random.int(1, 100) > SLIP,
      );
      for (const [id, result] of end.results) {
        if (!lacks(id)) continue;
        unknownTested += 1;
        if (result === "passed") passedByLuck += 1;
      }
      const start = end.start!;
      if (ids.indexOf(start) > ids.findIndex(lacks)) startedAfter += 1;
      if (lacks(start)) startedOnUnknown += 1;
    }

    // Measured: 2%, 10% and 62%. The seed is fixed, so these never vary by
    // chance, only with the rules.
    expect(passedByLuck / unknownTested).toBeLessThan(0.03);
    expect(startedAfter / STUDENTS).toBeLessThan(0.12);
    expect(startedOnUnknown / STUDENTS).toBeGreaterThan(0.6);
  });
});

/** A template asking for `a × 2`, with `a` from 1 to `max`. */
function template(
  id: string,
  level: Level,
  {
    kind = "number",
    max = 99,
  }: { kind?: "number" | "true-false"; max?: number } = {},
): ItemTemplate {
  return {
    id,
    version: 1,
    level,
    reviewed: true,
    kind,
    ranges: { a: [1, max] },
    generate: (random) => ({ a: random.int(1, max) }),
    answerOf: ({ a }) => (kind === "number" ? (a as number) * 2 : true),
    question: "ما ناتج `{a} × 2`؟",
    misconceptions: [],
    hints: ["فكّر في الضرب.", "اجمع `{a}` إلى نفسه."],
    solution: ["نضرب `{a} × 2`."],
  } as ItemTemplate;
}

/** Seeds 1, 2, 3…, so a test's draws are known. */
function counting(): () => number {
  let next = 0;
  return () => (next += 1);
}

describe("diagnosticItem", () => {
  const templates = [
    template("easy", 1),
    template("harder", 2),
    template("hardest", 3),
  ];

  it("asks at level 1, then at level 2", () => {
    const first = diagnosticItem(UNIT, "a", templates, [], counting());
    expect(first).toMatchObject({ templateId: "easy", level: 1 });
    const second = diagnosticItem(
      UNIT,
      "a",
      templates,
      [answer("a", true, 0)],
      counting(),
    );
    expect(second).toMatchObject({ templateId: "harder", level: 2 });
  });

  it("asks twice at level 1 when the skill has no other, never the same question", () => {
    const few = [template("easy", 1, { max: 2 })];
    for (const a of [1, 2]) {
      const asked = answer("a", true, 0, {
        templateId: "easy",
        numbers: { a },
      });
      const item = diagnosticItem(UNIT, "a", few, [asked], counting());
      expect(item.level).toBe(1);
      expect(sameItem(item, asked)).toBe(false);
    }
  });

  it("prefers a typed answer, at a level that has one", () => {
    const mixed = [
      template("true-or-false", 1, { kind: "true-false" }),
      template("typed", 1),
      template("only-true-or-false", 2, { kind: "true-false" }),
    ];
    const nextSeed = counting();
    for (let i = 0; i < 20; i++) {
      expect(diagnosticItem(UNIT, "a", mixed, [], nextSeed).templateId).toBe(
        "typed",
      );
    }
    expect(
      diagnosticItem(UNIT, "a", mixed, [answer("a", true, 0)], nextSeed)
        .templateId,
    ).toBe("only-true-or-false");
  });
});

describe("diagnosticAttempt", () => {
  const easy = template("easy", 1);
  const item = diagnosticItem(UNIT, "a", [easy], [], counting());
  const base = {
    id: "0b6f1c1e-3a7d-4c55-9f0e-2d8a4b6c7e91",
    studentId: "student-1",
    unit: { ...PLACE, contentVersion: "0123456789abcdef" },
    skill: "a",
    template: easy,
    item,
    itemKey: "7d4e2a90-1b3c-4f5d-8e6a-9c0b1d2e3f40",
    answeredAt: "2026-12-22T10:00:00.000Z",
  };
  const right = item.numbers.a! * 2;

  it("records one try without a hint, that the server accepts", () => {
    const attempt = diagnosticAttempt({ ...base, given: right });
    expect(attemptSchema.parse(attempt)).toEqual(attempt);
    expect(attempt).toMatchObject({
      ...PLACE,
      kind: "diagnostic",
      skill: "a",
      templateId: "easy",
      tryNumber: 1,
      hintsBefore: 0,
      answer: String(right),
      correct: true,
    });
  });

  it("records a student who didn't know as not right", () => {
    const attempt = diagnosticAttempt({ ...base, given: DIDNT_KNOW });
    expect(attemptSchema.parse(attempt)).toEqual(attempt);
    expect(attempt).toMatchObject({
      answer: DIDNT_KNOW,
      correct: false,
      misconceptionId: null,
    });
  });

  it("is read back as the skill's first answer", () => {
    const attempt = diagnosticAttempt({ ...base, given: right });
    expect(diagnosticOf(UNIT, [attempt])).toMatchObject({
      answered: 1,
      next: "a",
    });
  });
});

describe("diagnosticListProblems", () => {
  const entry = (id: string, kind: "core" | "prerequisite" = "core") => ({
    id,
    title: id,
    kind,
    prerequisites: [],
  });
  const skills = [
    entry("count", "prerequisite"),
    entry("add"),
    entry("double"),
  ];

  it("accepts core skills in the unit's order, or none", () => {
    expect(diagnosticListProblems({ skills, diagnostic: [] })).toEqual([]);
    expect(
      diagnosticListProblems({ skills, diagnostic: ["add", "double"] }),
    ).toEqual([]);
  });

  it.each([
    [["add", "add"], 'the diagnostic lists "add" twice'],
    [["other"], `the diagnostic lists "other", which isn't in this unit`],
    [
      ["count"],
      `the diagnostic lists "count", a prerequisite skill: it's tested when a wrong answer leads to it`,
    ],
    [
      ["double", "add"],
      'the diagnostic lists "add" after "double", which the unit teaches later',
    ],
  ])("refuses %j", (diagnostic, problem) => {
    expect(diagnosticListProblems({ skills, diagnostic })).toEqual([problem]);
  });
});
