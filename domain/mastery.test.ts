import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { StudentHistory, type Went } from "@/test/student-history";

import type { DiagnosticUnit } from "./diagnostic";
import type { Level } from "./item";
import {
  isKnown,
  isWeak,
  MASTERY_RIGHT,
  MASTERY_WINDOW,
  masteredByRound,
  type ProgressAttempt,
  progressIn,
  REVIEW_AFTER_DAYS,
  REVIEW_LENGTH,
  reviewDue,
  reviewResult,
} from "./mastery";

/** An invented unit: count → add → multiply, and shapes on its own. */
const UNIT: DiagnosticUnit = {
  curriculum: "sample",
  subject: "math",
  grade: 7,
  unit: "demo",
  skills: [
    { id: "count", prerequisites: [] },
    { id: "add", prerequisites: ["count"] },
    { id: "multiply", prerequisites: ["add"] },
    { id: "shapes", prerequisites: [] },
  ],
  diagnostic: ["add", "multiply"],
};

const TOP: Level = 3;
const DAY = 24 * 60 * 60 * 1000;

const student = () => new StudentHistory(UNIT);

const progress = (attempts: readonly ProgressAttempt[], top: Level = TOP) =>
  progressIn(UNIT, attempts, () => top);

const stateOf = ({ attempts }: StudentHistory, skill: string, top?: Level) =>
  progress(attempts, top).skills.get(skill)?.state;

const times = (went: Went, count: number) => Array<Went>(count).fill(went);

describe("the numbers of the rule", () => {
  it("are 4 of the last 5, and 2 questions of review after 7 days", () => {
    expect([MASTERY_RIGHT, MASTERY_WINDOW]).toEqual([4, 5]);
    expect([REVIEW_LENGTH, REVIEW_AFTER_DAYS]).toEqual([2, 7]);
  });
});

describe("mastered by practice", () => {
  it.each<[string, Went[], string]>([
    ["3 right", times("right", 3), "practising"],
    ["4 right", times("right", 4), "mastered"],
    ["4 of 5", ["right", "wrong", "right", "right", "right"], "mastered"],
    ["3 of 5", ["right", "wrong", "right", "wrong", "right"], "practising"],
    [
      "4 of the last 5, after many wrong",
      [...times("wrong", 9), ...times("right", 4)],
      "mastered",
    ],
    [
      "4 of 6, the first one out of sight",
      ["right", "wrong", "wrong", "right", "right", "right"],
      "practising",
    ],
  ])("with %s at the top level: %s", (_, went, state) => {
    expect(stateOf(student().practise("add", TOP, went), "add")).toBe(state);
  });

  it("counts only the skill's top level", () => {
    const lower = student()
      .practise("add", 1, times("right", 8))
      .practise("add", 2, times("right", 8));
    expect(stateOf(lower, "add")).toBe("practising");
    // A skill that has no level above 2.
    expect(stateOf(lower, "add", 2)).toBe("mastered");
    // Its answers at the level it lost count still.
    const before = student().practise("add", 3, times("right", 4));
    expect(stateOf(before, "add", 2)).toBe("mastered");
  });

  it("isn't broken by a wrong answer at a lower level", () => {
    const history = student()
      .practise("add", TOP, times("right", 4))
      .practise("add", 1, times("wrong", 5));
    expect(stateOf(history, "add")).toBe("mastered");
  });

  it("doesn't count a right answer on the second try", () => {
    const history = student().practise("add", TOP, [
      ...times("right", 3),
      ...times("second", 2),
    ]);
    expect(stateOf(history, "add")).toBe("practising");
  });

  it("counts an answer after a hint neither for the student nor against", () => {
    const three = student()
      .practise("add", TOP, times("right", 3))
      .practise("add", TOP, times("hinted", 5));
    expect(stateOf(three, "add")).toBe("practising");
    expect(stateOf(three.practise("add", TOP, ["right"]), "add")).toBe(
      "mastered",
    );
    three.practise("add", TOP, times("hinted-wrong", 3));
    expect(stateOf(three, "add")).toBe("mastered");
  });

  it("is lost at the second wrong answer in 5, and won again", () => {
    const history = student().practise("add", TOP, times("right", 5));
    expect(stateOf(history.practise("add", TOP, ["wrong"]), "add")).toBe(
      "mastered",
    );
    expect(stateOf(history.practise("add", TOP, ["wrong"]), "add")).toBe(
      "practising",
    );
    history.practise("add", TOP, times("right", 3));
    expect(stateOf(history, "add")).toBe("practising");
    expect(stateOf(history.practise("add", TOP, ["right"]), "add")).toBe(
      "mastered",
    );
  });

  it("says since when: the answer that first met the rule, not a later one", () => {
    const history = student().practise("add", TOP, times("right", 4));
    const since = history.now;
    history.practise("add", TOP, ["wrong", "right"]);
    expect(progress(history.attempts).skills.get("add")).toEqual({
      state: "mastered",
      since,
    });

    history.practise("add", TOP, [...times("wrong", 2), ...times("right", 4)]);
    expect(progress(history.attempts).skills.get("add")).toEqual({
      state: "mastered",
      since: history.now,
    });
  });

  it("counts every kind of practice, and the diagnostic not at all", () => {
    const history = student()
      .practise("add", TOP, ["right"], "practice")
      .practise("add", TOP, ["right"], "suggested-review")
      .practise("add", TOP, times("right", 2), "review");
    expect(stateOf(history, "add")).toBe("mastered");

    const tested = student()
      .practise("add", TOP, times("right", 3))
      .practise("add", TOP, ["right"], "diagnostic");
    expect(stateOf(tested, "add")).toBe("practising");
  });

  it("counts the skill's answers from another unit of the subject only", () => {
    const { attempts } = student().practise("add", TOP, times("right", 4));
    const moved = (change: Partial<ProgressAttempt>) =>
      progress(attempts.map((a) => ({ ...a, ...change }))).skills.get("add")
        ?.state;
    expect(moved({ unit: "other", grade: 6 })).toBe("mastered");
    expect(moved({ subject: "science" })).toBe("not-started");
    expect(moved({ curriculum: "other" })).toBe("not-started");
  });
});

describe("masteredByRound", () => {
  /** Whether a round of these attempts, by position, mastered "add". */
  const byRound = (
    { attempts }: StudentHistory,
    isOfRound: (position: number) => boolean,
  ) =>
    masteredByRound(
      UNIT,
      attempts,
      () => TOP,
      "add",
      new Set(attempts.filter((_, i) => isOfRound(i)).map((a) => a.itemKey)),
    );

  it("is the round whose answers completed the rule", () => {
    const history = student()
      .practise("add", TOP, times("right", 2))
      .practise("add", TOP, times("right", 5));
    expect(byRound(history, (i) => i >= 2)).toBe(true);
  });

  it("isn't a round that leaves the skill unmastered", () => {
    const history = student().practise("add", TOP, times("right", 3));
    expect(byRound(history, () => true)).toBe(false);
  });

  it("isn't a round on a skill mastered already", () => {
    const history = student()
      .practise("add", TOP, times("right", 5))
      .practise("add", TOP, times("right", 5));
    expect(byRound(history, (i) => i >= 5)).toBe(false);
  });

  it("isn't a round on a skill lost and won back within it", () => {
    const history = student()
      .practise("add", TOP, ["right", "right", "right", "wrong", "right"])
      .practise("add", TOP, ["wrong", ...times("right", 4)]);
    expect(stateOf(history, "add")).toBe("mastered");
    expect(byRound(history, (i) => i >= 5)).toBe(false);
  });

  it("is only the round that gave the last answer needed, of two at once", () => {
    // Two tabs, two right answers each, in turn, then hints in both: neither
    // round's own answers are enough, and the fourth completes the rule.
    const history = student()
      .practise("add", TOP, times("right", 4))
      .practise("add", TOP, times("hinted", 6));
    expect(byRound(history, (i) => i % 2 === 0)).toBe(false);
    expect(byRound(history, (i) => i % 2 === 1)).toBe(true);
    // The same with more right answers than needed, in both.
    const more = student().practise("add", TOP, times("right", 10));
    expect(byRound(more, (i) => i % 2 === 0)).toBe(false);
    expect(byRound(more, (i) => i % 2 === 1)).toBe(true);
  });

  it("is never two rounds at once, however their answers come", () => {
    const answer = fc.record({
      went: fc.constantFrom<Went>("right", "right", "right", "wrong", "hinted"),
      inFirst: fc.boolean(),
    });
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom<Went>("right", "wrong"), { maxLength: 6 }),
        fc.array(answer, { minLength: 1, maxLength: 10 }),
        (before, answers) => {
          const history = student()
            .practise("add", TOP, before)
            .practise(
              "add",
              TOP,
              answers.map(({ went }) => went),
            );
          const inFirst = (i: number) => answers[i - before.length]?.inFirst;
          const first = byRound(history, (i) => inFirst(i) === true);
          const second = byRound(history, (i) => inFirst(i) === false);
          expect(first && second).toBe(false);
        },
      ),
    );
  });

  it("is a round that wins back a skill lost before it", () => {
    const history = student()
      .practise("add", TOP, [...times("right", 4), ...times("wrong", 2)])
      .practise("add", TOP, times("right", 4));
    expect(byRound(history, (i) => i >= 6)).toBe(true);
  });
});

describe("what the diagnostic shows", () => {
  it("is passed with both questions right, and assumes what it builds on", () => {
    const history = student().diagnose("add", 2);
    const { skills } = progress(history.attempts);
    expect(Object.fromEntries(skills)).toEqual({
      count: { state: "assumed" },
      add: { state: "passed", since: history.now },
      multiply: { state: "not-started" },
      shapes: { state: "not-started" },
    });
  });

  it.each([0, 1] as const)("is weak, not started, with %i right", (right) => {
    const now = progress(student().diagnose("add", right).attempts);
    expect(now.skills.get("add")?.state).toBe("not-started");
    expect(isWeak(now, "add")).toBe(true);
    expect(isWeak(now, "shapes")).toBe(false);
  });

  it.each(["add", "count"])(
    "holds for %s until the first wrong answer, whatever its level or try",
    (skill) => {
      const state = skill === "add" ? "passed" : "assumed";
      const history = student()
        .diagnose("add", 2)
        .practise(skill, 1, ["right", "hinted", "right"]);
      expect(stateOf(history, skill)).toBe(state);
      expect(stateOf(history.practise(skill, 1, ["second"]), skill)).toBe(
        "practising",
      );
      // Then the rule applies, as to any other skill.
      history.practise(skill, TOP, times("right", 4));
      expect(stateOf(history, skill)).toBe("mastered");
    },
  );

  it("isn't undone by wrong answers from before it", () => {
    const history = student()
      .practise("add", 1, times("wrong", 3))
      .practise("count", 1, times("wrong", 3))
      .diagnose("add", 2);
    expect(stateOf(history, "add")).toBe("passed");
    expect(stateOf(history, "count")).toBe("assumed");
  });

  it("gives way to mastery by practice, right or wrong", () => {
    const passed = student()
      .diagnose("add", 2)
      .practise("add", TOP, times("right", 4));
    expect(stateOf(passed, "add")).toBe("mastered");

    const slipped = student()
      .practise("add", TOP, times("right", 4))
      .diagnose("add", 0);
    expect(stateOf(slipped, "add")).toBe("mastered");
    expect(isWeak(progress(slipped.attempts), "add")).toBe(false);
  });

  it("is known when passed or assumed, like a mastered skill", () => {
    const { skills } = progress(student().diagnose("add", 2).attempts);
    expect([...skills.values()].map(isKnown)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(isKnown(undefined)).toBe(false);
  });
});

/** Any history: practice and diagnostic answers on the unit's skills. */
const anyHistory = fc
  .array(
    fc.record({
      skill: fc.constantFrom("count", "add", "multiply", "shapes"),
      level: fc.constantFrom<Level>(1, 2, 3),
      went: fc.constantFrom<Went>("right", "right", "wrong", "second"),
      tested: fc.boolean(),
      pause: fc.constantFrom(0, DAY, 8 * DAY),
    }),
    { maxLength: 40 },
  )
  .map((steps) => {
    const history = student();
    for (const { skill, level, went, tested, pause } of steps) {
      history.wait(pause);
      if (tested) history.diagnose(skill, went === "right" ? 2 : 1);
      else history.practise(skill, level, [went]);
    }
    return history;
  });

describe("any history", () => {
  it("gives the same progress in whatever order it's read", () => {
    fc.assert(
      fc.property(
        anyHistory.chain((history) =>
          fc.tuple(
            fc.constant(history),
            fc.shuffledSubarray(history.attempts, {
              minLength: history.attempts.length,
            }),
          ),
        ),
        ([{ attempts, now }, shuffled]) => {
          const one = progress(attempts);
          const other = progress(shuffled);
          expect(other).toEqual(one);
          const later = now + 7 * DAY;
          expect(reviewDue(UNIT, other, shuffled, () => TOP, later)).toEqual(
            reviewDue(UNIT, one, attempts, () => TOP, later),
          );
        },
      ),
    );
  });

  it("agrees with the rule read off the last answers", () => {
    fc.assert(
      fc.property(anyHistory, ({ attempts }) => {
        const { skills } = progress(attempts);
        for (const [id, { state }] of skills) {
          const last = attempts
            .filter(
              (a) =>
                a.skill === id &&
                a.kind === "practice" &&
                a.level === TOP &&
                a.tryNumber === 1,
            )
            .slice(-5);
          expect(state === "mastered").toBe(
            last.filter((a) => a.correct).length >= 4,
          );
        }
      }),
    );
  });

  it("never makes a skill both known and weak", () => {
    fc.assert(
      fc.property(anyHistory, ({ attempts }) => {
        const now = progress(attempts);
        for (const [id, skill] of now.skills) {
          expect(isKnown(skill) && isWeak(now, id)).toBe(false);
        }
      }),
    );
  });
});

describe("reviewDue", () => {
  const due = ({ attempts }: StudentHistory, now: number) =>
    reviewDue(UNIT, progress(attempts), attempts, () => TOP, now);
  const mastered = (skill = "add") =>
    student().practise(skill, TOP, times("right", 4));

  it("comes exactly 7 days after a skill is mastered, not before", () => {
    const history = mastered();
    expect(due(history, history.now + 7 * DAY - 1)).toBeUndefined();
    expect(due(history, history.now + 7 * DAY)).toEqual({
      skill: "add",
      left: 2,
      clean: true,
    });
  });

  it("comes for a skill passed in the diagnostic too, never for an assumed one", () => {
    const history = student().diagnose("add", 2);
    expect(due(history, history.now + 7 * DAY)?.skill).toBe("add");
    history.practise("add", 1, ["wrong"]);
    expect(due(history, history.now + 7 * DAY)).toBeUndefined();
  });

  it("goes on with its second question, and ends after it", () => {
    const history = mastered().wait(7 * DAY);
    // Wrong, then right: one question, so one is left.
    history.practise("add", TOP, ["second"], "review");
    expect(due(history, history.now)).toMatchObject({ skill: "add", left: 1 });
    history.practise("add", TOP, ["right"], "review");
    expect(due(history, history.now)).toBeUndefined();
    expect(due(history, history.now + 365 * DAY)).toBeUndefined();
  });

  it.each([
    ["right", true],
    ["hinted", false],
    ["second", false],
    ["wrong", false],
  ] as const)(
    "remembers how its first question went when it's left: %s",
    (outcome, clean) => {
      // Mastered with 5 right, so that one wrong answer doesn't end it.
      const history = student()
        .practise("add", TOP, times("right", 5))
        .wait(7 * DAY)
        .practise("add", TOP, [outcome], "review");
      expect(due(history, history.now)).toEqual({
        skill: "add",
        left: 1,
        clean,
      });
    },
  );

  it("counts a question answered with a hint, but not an easier one", () => {
    const history = mastered().wait(7 * DAY);
    history.practise("add", 2, times("right", 2), "review");
    expect(due(history, history.now)?.left).toBe(2);
    history.practise("add", TOP, ["hinted"], "review");
    expect(due(history, history.now)?.left).toBe(1);
  });

  it("isn't done by ordinary practice", () => {
    const history = mastered().wait(7 * DAY);
    history.practise("add", TOP, times("right", 5));
    expect(due(history, history.now)?.left).toBe(2);
  });

  it("isn't due for a skill no longer mastered, and comes again once it is", () => {
    const history = mastered().wait(7 * DAY);
    history.practise("add", TOP, times("wrong", 2), "review");
    expect(due(history, history.now)).toBeUndefined();

    history.practise("add", TOP, times("right", 4));
    expect(due(history, history.now + 7 * DAY - 1)).toBeUndefined();
    // The first review's wrong answers say nothing about this one.
    expect(due(history, history.now + 7 * DAY)).toEqual({
      skill: "add",
      left: 2,
      clean: true,
    });
  });

  it("isn't done by answers to an older review, given before this one is due", () => {
    // Lost and mastered again on one phone; another, offline, still shows the
    // first review.
    const history = mastered().wait(7 * DAY);
    history.practise("add", TOP, times("wrong", 2));
    history.practise("add", TOP, times("right", 4));
    const again = history.now;
    history.wait(DAY).practise("add", TOP, times("right", 2), "review");
    expect(due(history, again + 7 * DAY)?.left).toBe(2);
  });

  it("counts an answer from the very moment the review is due", () => {
    const answeredAfter = (wait: number) => {
      const history = mastered();
      const { now } = history;
      // An answer comes a second after the one before it.
      history.wait(wait - 1000).practise("add", TOP, ["right"], "review");
      return due(history, now + 8 * DAY)?.left;
    };
    expect(answeredAfter(7 * DAY - 1)).toBe(2);
    expect(answeredAfter(7 * DAY)).toBe(1);
  });

  it("is one at a time: the one due first", () => {
    const history = mastered("shapes")
      .wait(DAY)
      .practise("add", TOP, times("right", 4))
      .wait(7 * DAY);
    expect(due(history, history.now)?.skill).toBe("shapes");
    history.practise("shapes", TOP, times("right", 2), "review");
    expect(due(history, history.now)?.skill).toBe("add");
  });
});

describe("reviewResult", () => {
  /** What a review of "add" showed, a week after `history`. */
  const after = (history: StudentHistory, went: Went[]) => {
    history.wait(7 * DAY).practise("add", TOP, went, "review");
    const { skills } = progress(history.attempts);
    return reviewResult(
      skills.get("add"),
      went.every((how) => how === "right"),
    );
  };
  const mastered = () => student().practise("add", TOP, times("right", 5));
  const passed = () => student().diagnose("add", 2);

  it("is clean when every question was right on the first try", () => {
    expect(after(mastered(), ["right", "right"])).toBe("clean");
    expect(after(passed(), ["right", "right"])).toBe("clean");
  });

  it("is known after a slip or a hint that leaves the skill known", () => {
    expect(after(mastered(), ["wrong", "right"])).toBe("known");
    expect(after(mastered(), ["hinted", "hinted-wrong"])).toBe("known");
    expect(after(passed(), ["hinted", "right"])).toBe("known");
  });

  it("asks for practice once the skill isn't known any more", () => {
    expect(after(mastered(), ["wrong", "wrong"])).toBe("practise");
    // Two questions passed it, so one wrong answer is enough.
    expect(after(passed(), ["right", "wrong"])).toBe("practise");
  });
});
