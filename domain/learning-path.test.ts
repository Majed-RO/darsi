import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { StudentHistory, type Went } from "@/test/student-history";

import { MAX_DIAGNOSTIC_SKILLS } from "./content";
import { diagnosticOf, type DiagnosticUnit } from "./diagnostic";
import type { Level } from "./item";
import {
  pathIn,
  startWith,
  type Suggestion,
  suggestionIn,
} from "./learning-path";
import { isKnown, progressIn } from "./mastery";
import type { SkillNode } from "./skill-map";

const skill = (id: string, ...prerequisites: string[]): SkillNode => ({
  id,
  prerequisites,
});

/**
 * An invented unit. "multiply" doesn't need "subtract", so a student can pass
 * it and miss "subtract"; "shapes" is needed by nothing the diagnostic tests.
 */
const UNIT: DiagnosticUnit = {
  curriculum: "sample",
  subject: "math",
  grade: 7,
  unit: "demo",
  skills: [
    skill("count"),
    skill("shapes"),
    skill("add", "count"),
    skill("subtract", "add"),
    skill("order", "subtract"),
    skill("multiply", "add"),
    skill("divide", "multiply"),
    skill("mixed", "order", "divide"),
  ],
  diagnostic: ["add", "subtract", "multiply"],
};

const TOP: Level = 2;
const progress = ({ attempts }: StudentHistory, unit = UNIT) =>
  progressIn(unit, attempts, () => TOP);
const suggested = (history: StudentHistory, unit = UNIT) =>
  suggestionIn(unit, progress(history, unit), history.attempts);

const student = () => new StudentHistory(UNIT);
const times = (went: Went, count: number) => Array<Went>(count).fill(went);

/** A student who got only "subtract" wrong in the diagnostic. */
const missingSubtract = () =>
  student().diagnose("add", 2).diagnose("subtract", 0).diagnose("multiply", 2);

/** A student who got everything right in it. */
const strong = () =>
  student().diagnose("add", 2).diagnose("subtract", 2).diagnose("multiply", 2);

describe("suggestionIn", () => {
  it("is the starting point until its last question, practice or not", () => {
    const history = student();
    expect(suggested(history)).toEqual({
      kind: "starting-point",
      begun: false,
    });
    history.practise("add", 1, times("right", 5));
    expect(suggested(history)).toEqual({
      kind: "starting-point",
      begun: false,
    });
    history.diagnose("add", 2);
    expect(suggested(history)).toEqual({ kind: "starting-point", begun: true });
  });

  it("then starts where the diagnostic says, and says why", () => {
    expect(suggested(missingSubtract())).toEqual({
      kind: "next",
      skill: "subtract",
      reason: "starting-point",
    });
    expect(suggested(strong())).toEqual({
      kind: "next",
      skill: "divide",
      reason: "new",
    });
  });

  it("begins with the first skill of a unit that has no diagnostic", () => {
    const unit = { ...UNIT, diagnostic: [] };
    expect(suggested(student(), unit)).toEqual({
      kind: "next",
      skill: "count",
      reason: "new",
    });
  });

  it("goes on with the skill last practised, until it's mastered", () => {
    const history = missingSubtract().practise("subtract", 1, ["right"]);
    expect(suggested(history)).toEqual({ kind: "continue", skill: "subtract" });
    history.practise("subtract", TOP, times("right", 4));
    expect(suggested(history)?.kind).toBe("next");
  });

  it("goes on after the skill just mastered, not after the furthest one passed", () => {
    // "multiply", further on, was passed: "divide" would leave "order" behind.
    const history = missingSubtract().practise(
      "subtract",
      TOP,
      times("right", 4),
    );
    expect(suggested(history)).toEqual({
      kind: "next",
      skill: "order",
      reason: "new",
    });
  });

  it("keeps the unit's order ahead, rather than every weak skill first", () => {
    const history = student()
      .diagnose("add", 2)
      .diagnose("subtract", 0)
      .diagnose("multiply", 0)
      .practise("subtract", TOP, times("right", 4));
    expect(suggested(history)).toMatchObject({ skill: "order", reason: "new" });
    history.practise("order", TOP, times("right", 4));
    expect(suggested(history)).toMatchObject({
      skill: "multiply",
      reason: "starting-point",
    });
  });

  it("goes back for a skill the next one needs, then goes on to that one", () => {
    // "mixed" needs "order", never tried, which needs the weak "subtract".
    const history = missingSubtract().practise(
      "divide",
      TOP,
      times("right", 4),
    );
    for (const id of ["subtract", "order"]) {
      expect(suggested(history)).toEqual({
        kind: "next",
        skill: id,
        reason: "needed",
        neededFor: "mixed",
      });
      history.practise(id, TOP, times("right", 4));
    }
    expect(suggested(history)).toEqual({
      kind: "next",
      skill: "mixed",
      reason: "new",
    });
  });

  it("leaves a weak skill that nothing ahead needs for the end", () => {
    const unit = { ...UNIT, diagnostic: ["add", "shapes"] };
    const history = student()
      .diagnose("shapes", 1)
      .diagnose("add", 2)
      .practise("subtract", TOP, times("right", 4));
    for (const id of ["order", "multiply", "divide", "mixed"]) {
      expect(suggested(history, unit)).toMatchObject({ skill: id });
      history.practise(id, TOP, times("right", 4));
    }
    expect(suggested(history, unit)).toEqual({
      kind: "next",
      skill: "shapes",
      reason: "starting-point",
    });
  });

  it("starts where a diagnostic says, when it came after some mastery", () => {
    // "shapes", new, comes after "count" and before the weak "add".
    const history = student()
      .practise("count", TOP, times("right", 4))
      .diagnose("add", 0)
      .diagnose("count", 2);
    expect(suggested(history)).toMatchObject({
      skill: "add",
      reason: "starting-point",
    });
  });

  it("goes on after the furthest skill passed when the diagnostic came later", () => {
    const history = student().practise("count", TOP, times("right", 4));
    history.diagnose("add", 2).diagnose("subtract", 2).diagnose("multiply", 2);
    expect(suggested(history)).toMatchObject({ skill: "divide" });
  });

  it("starts after a skill passed in the diagnostic, though mastered before it", () => {
    const unit = {
      ...UNIT,
      skills: [skill("shapes"), skill("add"), skill("order")],
      diagnostic: ["add"],
    };
    const history = student()
      .practise("add", TOP, times("right", 4))
      .diagnose("add", 2);
    expect(diagnosticOf(unit, history.attempts).start).toBe("order");
    expect(suggested(history, unit)).toMatchObject({ skill: "order" });
  });

  it("counts mastery at the moment the diagnostic ends as before it", () => {
    const unit = { ...UNIT, diagnostic: ["shapes"] };
    const after = (between: number) => {
      const history = student()
        .diagnose("shapes", 0)
        .wait(between)
        .practise("add", TOP, times("right", 4));
      return suggested(history, unit);
    };
    // The fourth answer comes 4 seconds after the diagnostic's last one.
    expect(after(-4000)).toMatchObject({ skill: "shapes" });
    expect(after(-3999)).toMatchObject({ skill: "subtract" });
  });

  it("goes on with a skill the student chose, when nothing it needs is weak", () => {
    const history = missingSubtract().practise("divide", 1, ["wrong"]);
    expect(suggested(history)).toEqual({ kind: "continue", skill: "divide" });
  });

  it("goes back to a weak skill that the one practised builds on", () => {
    // "mixed" builds on "subtract", through "order".
    const needed = {
      kind: "next",
      skill: "subtract",
      reason: "needed",
      neededFor: "mixed",
    };
    const history = missingSubtract().practise("mixed", 1, ["wrong"]);
    expect(suggested(history)).toEqual(needed);
    history.practise("subtract", 1, ["right"]).practise("mixed", 1, ["wrong"]);
    expect(suggested(history)).toEqual(needed);
  });

  it("goes on with a skill whose weak foundation nothing needs any more", () => {
    // "order" builds on "add", but through "subtract", which is known.
    const history = strong()
      .practise("subtract", TOP, times("right", 4))
      .practise("add", 1, ["wrong"])
      .practise("order", 1, ["wrong"]);
    expect(suggested(history)).toEqual({ kind: "continue", skill: "order" });
  });

  it("says a skill is to be practised again when it's no longer known", () => {
    const history = missingSubtract()
      .practise("subtract", TOP, times("right", 4))
      .practise("order", TOP, times("right", 4))
      .practise("multiply", 1, ["wrong"], "suggested-review");
    expect(suggested(history)).toEqual({
      kind: "next",
      skill: "multiply",
      reason: "again",
    });
  });

  it("doesn't go on with a skill it's only reviewed for", () => {
    const history = missingSubtract()
      .practise("subtract", 1, ["wrong"])
      .practise("shapes", 1, ["right"], "suggested-review");
    expect(suggested(history)).toEqual({ kind: "continue", skill: "subtract" });
  });

  it("doesn't go on with a skill already known", () => {
    const history = strong().practise("add", 1, ["right"]);
    expect(suggested(history)).toMatchObject({ kind: "next", skill: "divide" });
  });

  it("isn't changed by another subject's practice", () => {
    const history = strong();
    const other = new StudentHistory({ ...UNIT, subject: "science" })
      .wait(1_000_000)
      .practise("order", 1, ["wrong"]);
    history.attempts.push(...other.attempts);
    expect(suggested(history)).toMatchObject({ kind: "next", skill: "divide" });
  });

  it("is nothing when every skill is known", () => {
    const history = strong();
    for (const id of ["shapes", "order", "divide", "mixed"]) {
      history.practise(id, TOP, times("right", 4));
    }
    expect(suggested(history)).toBeUndefined();
  });
});

describe("startWith", () => {
  const first = (history: StudentHistory, id: string) =>
    startWith(UNIT, progress(history), id, suggested(history));

  it("is the first direct prerequisite that isn't known", () => {
    expect(first(missingSubtract(), "order")).toBe("subtract");
    // "order" comes before "divide", and "subtract" is "order"'s to name.
    expect(first(missingSubtract(), "mixed")).toBe("order");
  });

  it("is nothing when every prerequisite is known, or there's none", () => {
    expect(first(missingSubtract(), "divide")).toBeUndefined();
    expect(first(missingSubtract(), "shapes")).toBeUndefined();
    expect(first(missingSubtract(), "unknown")).toBeUndefined();
  });

  it("is nothing for a skill the student knows already", () => {
    const history = student().practise("order", TOP, times("right", 4));
    expect(first(history, "order")).toBeUndefined();
  });

  it("is nothing for the skill Darsi suggests", () => {
    const notTested = student();
    const here: Suggestion = { kind: "next", skill: "add", reason: "again" };
    const now = progress(notTested);
    expect(startWith(UNIT, now, "add", here)).toBeUndefined();
    expect(
      startWith(UNIT, now, "add", { kind: "continue", skill: "add" }),
    ).toBeUndefined();
    const elsewhere: Suggestion = { ...here, skill: "shapes" };
    expect(startWith(UNIT, now, "add", elsewhere)).toBe("count");
  });

  it("is nothing until the starting point is finished", () => {
    const history = student();
    expect(first(history, "mixed")).toBeUndefined();
    history.diagnose("add", 0);
    expect(first(history, "mixed")).toBeUndefined();
    history.diagnose("count", 0);
    expect(first(history, "mixed")).toBe("order");
  });
});

describe("pathIn", () => {
  it("gives the progress and the suggestion together", () => {
    const history = missingSubtract();
    const now = progress(history);
    expect(pathIn(UNIT, history.attempts, () => TOP)).toEqual({
      progress: now,
      suggestion: suggested(history),
    });
  });

  it("has no suggestion once every skill is known", () => {
    const unit = { ...UNIT, skills: [skill("add")], diagnostic: ["add"] };
    const { attempts } = student().diagnose("add", 2);
    expect(pathIn(unit, attempts, () => TOP)).not.toHaveProperty("suggestion");
  });
});

/** Some of these skills, at most `most` of them, in their order. */
const someOf = (ids: string[], most: number) =>
  fc.subarray(ids, { maxLength: Math.min(ids.length, most) });

/** A unit of 1 to 10 skills, each needing some before it, and what it tests. */
const anyUnit: fc.Arbitrary<DiagnosticUnit> = fc
  .integer({ min: 1, max: 10 })
  .chain((count) => {
    const ids = Array.from({ length: count }, (_, i) => `s${i}`);
    return fc
      .tuple(
        fc.tuple(...ids.map((_, i) => someOf(ids.slice(0, i), 3))),
        someOf(ids, MAX_DIAGNOSTIC_SKILLS),
      )
      .map(([prerequisites, diagnostic]) => ({
        ...UNIT,
        skills: ids.map((id, i) => skill(id, ...(prerequisites[i] ?? []))),
        diagnostic,
      }));
  });

describe("a student who follows every suggestion", () => {
  it("starts where the diagnostic says, and gets to know every skill", () => {
    fc.assert(
      fc.property(
        anyUnit,
        fc.func(fc.constantFrom<0 | 1 | 2>(0, 1, 2)),
        (unit, rightOn) => {
          const history = new StudentHistory(unit);
          let start: string | undefined;
          for (;;) {
            const now = diagnosticOf(unit, history.attempts);
            start = now.start;
            if (now.next === undefined) break;
            history.diagnose(now.next, rightOn(now.next));
          }

          const path: string[] = [];
          for (;;) {
            const now = suggested(history, unit);
            if (now === undefined) break;
            if (now.kind !== "next") throw new Error("Nothing is unfinished");
            path.push(now.skill);
            // Never the same skill twice, so it ends.
            expect(new Set(path).size).toBe(path.length);
            history.practise(now.skill, 1, ["right"]);
            expect(suggested(history, unit)).toEqual({
              kind: "continue",
              skill: now.skill,
            });
            history.practise(now.skill, TOP, times("right", 4));
          }

          expect(path[0]).toBe(start);
          const { skills } = progress(history, unit);
          expect([...skills.values()].every(isKnown)).toBe(true);
        },
      ),
    );
  });

  it("is never sent to a new skill before one it needs", () => {
    fc.assert(
      fc.property(
        anyUnit,
        fc.array(
          fc.tuple(
            fc.nat({ max: 9 }),
            fc.constantFrom<Went>("right", "wrong"),
            fc.boolean(),
          ),
          { maxLength: 30 },
        ),
        (unit, steps) => {
          const history = new StudentHistory(unit);
          for (const [position, went, tested] of steps) {
            const { id } = unit.skills[position % unit.skills.length]!;
            if (tested) history.diagnose(id, went === "right" ? 2 : 0);
            else history.practise(id, TOP, times(went, 4));
          }
          const now = suggested(history, unit);
          if (now?.kind !== "next") return;
          const { skills } = progress(history, unit);
          expect(isKnown(skills.get(now.skill))).toBe(false);
          if (now.reason !== "new" && now.reason !== "needed") return;
          const { prerequisites } = unit.skills.find(
            ({ id }) => id === now.skill,
          )!;
          expect(prerequisites.every((id) => isKnown(skills.get(id)))).toBe(
            true,
          );
        },
      ),
    );
  });
});
