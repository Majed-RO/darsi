import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  dependsOn,
  goOnAfter,
  missingFor,
  repeatedSkills,
  type SkillNode,
  skillMapProblems,
  startIn,
} from "./skill-map";

/** A skill with its prerequisites, shorter to write. */
function skill(id: string, ...prerequisites: string[]): SkillNode {
  return { id, prerequisites };
}

/** Says yes to these skills only. */
function only(...ids: string[]): (skill: string) => boolean {
  return (skill) => ids.includes(skill);
}

/**
 * A sound skill map of 1 to 12 skills, in any order, with which skills are
 * mastered. Each skill's prerequisites come from the skills built before it,
 * so there's no circle, and the map's order is then shuffled.
 */
const soundMap = fc.integer({ min: 1, max: 12 }).chain((count) => {
  const indexes = Array.from({ length: count }, (_, i) => i);
  return fc
    .tuple(
      fc.tuple(...indexes.map((i) => fc.subarray(indexes.slice(0, i)))),
      fc.shuffledSubarray(indexes, { minLength: count, maxLength: count }),
      fc.array(fc.boolean(), { minLength: count, maxLength: count }),
    )
    .map(([prerequisites, order, mastered]) => ({
      skills: order.map((i) =>
        skill(`s${i}`, ...(prerequisites[i] ?? []).map((p) => `s${p}`)),
      ),
      isMastered: (id: string) => mastered[Number(id.slice(1))] === true,
    }));
});

describe("dependsOn", () => {
  const map = [
    skill("count"),
    skill("add", "count"),
    skill("multiply", "add"),
    skill("shapes"),
  ];

  it("finds a direct prerequisite", () => {
    expect(dependsOn(map, "add", "count")).toBe(true);
  });

  it("finds a prerequisite through another skill", () => {
    expect(dependsOn(map, "multiply", "count")).toBe(true);
  });

  it("doesn't count a skill as its own prerequisite, or one the other way", () => {
    expect(dependsOn(map, "add", "add")).toBe(false);
    expect(dependsOn(map, "count", "add")).toBe(false);
  });

  it("doesn't count an unrelated or unknown skill", () => {
    expect(dependsOn(map, "multiply", "shapes")).toBe(false);
    expect(dependsOn(map, "unknown", "count")).toBe(false);
    expect(dependsOn(map, "add", "unknown")).toBe(false);
  });

  it("stops on a map with a cycle", () => {
    const circle = [skill("a", "b"), skill("b", "a")];
    expect(dependsOn(circle, "a", "c")).toBe(false);
    expect(dependsOn(circle, "a", "a")).toBe(true);
  });

  it("agrees with the prerequisites each skill was built from", () => {
    fc.assert(
      fc.property(soundMap, ({ skills }) => {
        for (const s of skills) {
          for (const p of s.prerequisites)
            expect(dependsOn(skills, s.id, p)).toBe(true);
          expect(dependsOn(skills, s.id, s.id)).toBe(false);
        }
      }),
    );
  });
});

describe("skillMapProblems", () => {
  it("finds nothing wrong in a sound map", () => {
    expect(
      skillMapProblems([
        skill("add"),
        skill("subtract", "add"),
        skill("order", "add", "subtract"),
      ]),
    ).toEqual([]);
  });

  it("accepts a prerequisite listed after the skill that needs it", () => {
    expect(skillMapProblems([skill("subtract", "add"), skill("add")])).toEqual(
      [],
    );
  });

  it("finds two skills with the same ID", () => {
    expect(skillMapProblems([skill("add"), skill("add")])).toEqual([
      { kind: "duplicate", skill: "add" },
    ]);
  });

  it("finds a prerequisite that isn't in the unit", () => {
    expect(skillMapProblems([skill("subtract", "add")])).toEqual([
      { kind: "missing-prerequisite", skill: "subtract", prerequisite: "add" },
    ]);
  });

  it("finds a prerequisite named twice", () => {
    expect(
      skillMapProblems([skill("add"), skill("subtract", "add", "add")]),
    ).toEqual([
      { kind: "repeated-prerequisite", skill: "subtract", prerequisite: "add" },
    ]);
  });

  it("finds a skill that depends on itself", () => {
    expect(skillMapProblems([skill("add", "add")])).toEqual([
      { kind: "cycle", skills: ["add"] },
    ]);
  });

  it("finds skills that depend on each other", () => {
    expect(skillMapProblems([skill("a", "b"), skill("b", "a")])).toEqual([
      { kind: "cycle", skills: ["a", "b"] },
    ]);
  });

  it("finds a longer circle, and only the skills in it", () => {
    expect(
      skillMapProblems([
        skill("start"),
        skill("a", "start", "c"),
        skill("b", "a"),
        skill("c", "b"),
      ]),
    ).toEqual([{ kind: "cycle", skills: ["a", "c", "b"] }]);
  });

  it("reports every kind of problem at once", () => {
    expect(
      skillMapProblems([skill("a", "a"), skill("a"), skill("b", "missing")]),
    ).toEqual([
      { kind: "duplicate", skill: "a" },
      { kind: "missing-prerequisite", skill: "b", prerequisite: "missing" },
      { kind: "cycle", skills: ["a"] },
    ]);
  });

  it("finds nothing wrong in any map whose prerequisites form no circle", () => {
    fc.assert(
      fc.property(soundMap, ({ skills }) => {
        expect(skillMapProblems(skills)).toEqual([]);
      }),
    );
  });

  it("finds a circle when a skill is made a prerequisite of its own prerequisite", () => {
    const withPrerequisite = soundMap.filter(({ skills }) =>
      skills.some((s) => s.prerequisites.length > 0),
    );
    fc.assert(
      fc.property(withPrerequisite, ({ skills }) => {
        const dependent = skills.find((s) => s.prerequisites.length > 0)!;
        const prerequisite = dependent.prerequisites[0]!;
        const changed = skills.map((s) =>
          s.id === prerequisite
            ? skill(s.id, ...s.prerequisites, dependent.id)
            : s,
        );
        expect(skillMapProblems(changed).some((p) => p.kind === "cycle")).toBe(
          true,
        );
      }),
    );
  });
});

describe("repeatedSkills", () => {
  const unit = (name: string, ...ids: string[]) => ({
    name,
    skills: ids.map((id) => skill(id)),
  });

  it("finds nothing when each unit of a subject has its own skills", () => {
    expect(
      repeatedSkills([
        unit("grade-6/whole-numbers", "compare-whole"),
        unit("grade-7/integers", "number-line", "compare-integers"),
      ]),
    ).toEqual([]);
  });

  it("finds a skill ID used again in another unit, in any grade", () => {
    expect(
      repeatedSkills([
        unit("grade-6/whole-numbers", "compare"),
        unit("grade-7/integers", "number-line", "compare"),
        unit("grade-7/fractions", "compare"),
      ]),
    ).toEqual([
      {
        skill: "compare",
        unit: "grade-7/integers",
        first: "grade-6/whole-numbers",
      },
      {
        skill: "compare",
        unit: "grade-7/fractions",
        first: "grade-6/whole-numbers",
      },
    ]);
  });

  it("leaves a skill listed twice in one unit to that unit's map", () => {
    expect(repeatedSkills([unit("grade-7/integers", "add", "add")])).toEqual(
      [],
    );
  });
});

describe("startIn", () => {
  const map = [skill("add"), skill("compare"), skill("order", "compare")];
  const start = (known: string[], weak: string[], lastPassed?: string) =>
    startIn(
      map,
      { isKnown: only(...known), isWeak: only(...weak) },
      lastPassed,
    );

  it("is the earliest weak skill, before a new one on the way to it", () => {
    expect(start(["add"], ["order"], "add")).toBe("order");
    expect(start(["order"], ["compare", "add"], "order")).toBe("add");
  });

  it("goes on after the last skill passed when none is weak", () => {
    expect(start(["compare"], [], "compare")).toBe("order");
    expect(start([], [])).toBe("add");
    expect(start(["add", "compare", "order"], [], "order")).toBeUndefined();
  });
});

describe("goOnAfter", () => {
  // Nothing builds on "shapes".
  const map = [
    skill("shapes"),
    skill("add"),
    skill("subtract", "add"),
    skill("compare"),
    skill("order", "compare", "subtract"),
  ];
  const next = (known: string[], weak: string[] = [], after?: string) =>
    goOnAfter(map, { isKnown: only(...known), isWeak: only(...weak) }, after);

  it("keeps the map's order ahead, weak or new", () => {
    expect(next([])).toEqual({ skill: "shapes" });
    expect(next(["add"], [], "add")).toEqual({ skill: "subtract" });
    expect(next(["add"], ["subtract"], "add")).toEqual({ skill: "subtract" });
    expect(next(["add"], ["compare"], "add")).toEqual({ skill: "subtract" });
  });

  it("goes back for a skill once the one ahead needs it, tested or not", () => {
    const needed = { skill: "subtract", neededFor: "order" };
    expect(next(["add", "compare"], ["subtract"], "compare")).toEqual(needed);
    expect(next(["add", "compare"], [], "compare")).toEqual(needed);
    expect(next(["add", "subtract", "compare"], [], "compare")).toEqual({
      skill: "order",
    });
  });

  it("begins with what the missing skill itself needs", () => {
    expect(next(["compare"], ["subtract"], "compare")).toEqual({
      skill: "add",
      neededFor: "order",
    });
  });

  it("doesn't go back for what a known skill builds on", () => {
    expect(next(["subtract", "compare"], ["add"], "compare")).toEqual({
      skill: "order",
    });
  });

  it("leaves a skill that nothing ahead needs for the end", () => {
    const rest = ["add", "subtract", "compare"];
    expect(next(rest, ["shapes"], "compare")).toEqual({ skill: "order" });
    expect(next([...rest, "order"], ["shapes"], "order")).toEqual({
      skill: "shapes",
    });
  });

  it("then takes a weak skill before one that wasn't tried", () => {
    expect(next(["add", "compare", "order"], ["subtract"], "order")).toEqual({
      skill: "subtract",
    });
  });

  it("follows the prerequisites when the map's order doesn't", () => {
    const reversed = map.toReversed();
    const first = (...known: string[]) =>
      goOnAfter(reversed, { isKnown: only(...known), isWeak: only("order") });
    expect(first()).toEqual({ skill: "compare", neededFor: "order" });
    expect(first("compare")).toEqual({ skill: "add", neededFor: "order" });
    expect(first("compare", "add", "subtract")).toEqual({ skill: "order" });
  });

  it("is nothing when every skill is known", () => {
    const all = map.map(({ id }) => id);
    expect(next(all, [], "add")).toBeUndefined();
  });
});

describe("missingFor", () => {
  const map = [
    skill("count"),
    skill("add", "count"),
    skill("subtract", "count"),
    skill("order", "add", "subtract"),
  ];
  const missing = (...known: string[]) =>
    missingFor(map, only(...known), "order").sort();

  it("lists the prerequisites not known, and theirs, once each", () => {
    expect(missing()).toEqual(["add", "count", "subtract"]);
    expect(missing("add")).toEqual(["count", "subtract"]);
  });

  it("stops at a skill that is known", () => {
    expect(missing("add", "subtract")).toEqual([]);
  });
});

/** A sound map, what the student knows of it, and one of its skills. */
const placed = fc
  .tuple(soundMap, fc.func(fc.boolean()), fc.nat())
  .map(([{ skills, isMastered: isKnown }, maybeWeak, position]) => ({
    skills,
    isKnown,
    isWeak: (id: string) => !isKnown(id) && maybeWeak(id),
    after: skills[position % skills.length]!.id,
  }));

describe("in any map, while a skill is left", () => {
  it("goes on to a skill whose prerequisites are all known", () => {
    fc.assert(
      fc.property(placed, ({ skills, isKnown, isWeak, after }) => {
        const step = goOnAfter(skills, { isKnown, isWeak }, after);
        if (skills.every(({ id }) => isKnown(id))) {
          expect(step).toBeUndefined();
          return;
        }
        const chosen = skills.find(({ id }) => id === step!.skill)!;
        expect(isKnown(chosen.id)).toBe(false);
        expect(chosen.prerequisites.every(isKnown)).toBe(true);
        if (step!.neededFor !== undefined) {
          expect(isKnown(step!.neededFor)).toBe(false);
          expect(dependsOn(skills, step!.neededFor, chosen.id)).toBe(true);
        }
      }),
    );
  });

  it("goes back only for what's needed, until nothing is left ahead", () => {
    fc.assert(
      fc.property(placed, ({ skills, isKnown, isWeak, after }) => {
        const position = skills.findIndex(({ id }) => id === after);
        const ahead = skills.slice(position + 1);
        const target = ahead.find(({ id }) => !isKnown(id))?.id;
        if (target === undefined) return;
        const step = goOnAfter(skills, { isKnown, isWeak }, after)!;
        expect(step.neededFor ?? step.skill).toBe(target);
      }),
    );
  });

  it("starts with a weak skill that builds on no other, or a ready one", () => {
    fc.assert(
      fc.property(placed, ({ skills, isKnown, isWeak, after }) => {
        const start = startIn(skills, { isKnown, isWeak }, after);
        if (skills.every(({ id }) => isKnown(id))) {
          expect(start).toBeUndefined();
          return;
        }
        const chosen = skills.find(({ id }) => id === start)!;
        expect(isKnown(chosen.id)).toBe(false);
        const weak = skills.map(({ id }) => id).filter(isWeak);
        if (weak.length === 0) {
          expect(chosen.prerequisites.every(isKnown)).toBe(true);
          return;
        }
        expect(weak).toContain(chosen.id);
        expect(weak.some((id) => dependsOn(skills, chosen.id, id))).toBe(false);
      }),
    );
  });
});
