import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  dependsOn,
  recommendedNextSkill,
  repeatedSkills,
  type SkillNode,
  skillMapProblems,
} from "./skill-map";

/** A skill with its prerequisites, shorter to write. */
function skill(id: string, ...prerequisites: string[]): SkillNode {
  return { id, prerequisites };
}

function masteredOnly(...ids: string[]): (skill: string) => boolean {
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

describe("recommendedNextSkill", () => {
  const map = [
    skill("add"),
    skill("subtract", "add"),
    skill("compare"),
    skill("order", "compare", "subtract"),
  ];

  it("suggests the first skill when nothing is mastered", () => {
    expect(recommendedNextSkill(map, masteredOnly())).toBe("add");
  });

  it("suggests the first skill not mastered", () => {
    expect(recommendedNextSkill(map, masteredOnly("add"))).toBe("subtract");
  });

  it("skips a skill whose prerequisites aren't all mastered", () => {
    // Mastered out of order: "subtract" was chosen freely, without "add".
    expect(recommendedNextSkill(map, masteredOnly("subtract"))).toBe("add");
    expect(
      recommendedNextSkill(map, masteredOnly("add", "subtract", "compare")),
    ).toBe("order");
  });

  it("suggests nothing when every skill is mastered", () => {
    expect(
      recommendedNextSkill(
        map,
        masteredOnly("add", "subtract", "compare", "order"),
      ),
    ).toBeUndefined();
  });

  it("always suggests the first skill not mastered whose prerequisites are", () => {
    fc.assert(
      fc.property(soundMap, ({ skills, isMastered }) => {
        const ready = (s: SkillNode) =>
          !isMastered(s.id) && s.prerequisites.every(isMastered);
        const suggested = recommendedNextSkill(skills, isMastered);

        if (skills.every((s) => isMastered(s.id))) {
          expect(suggested).toBeUndefined();
          return;
        }
        // In a sound map, something is always ready while a skill is left.
        expect(suggested).toBeDefined();
        const index = skills.findIndex((s) => s.id === suggested);
        expect(ready(skills[index]!)).toBe(true);
        expect(skills.slice(0, index).some(ready)).toBe(false);
      }),
    );
  });
});
