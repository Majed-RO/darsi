// A unit's skill map: its skills in the order they're learned, each with the
// skills of the same unit that should be mastered first (ADR 007). A skill's
// ID is unique within its subject, not only its unit.
//
// The content build refuses a map with a problem, so the app can rely on a
// map that has none: every prerequisite exists, and no skill depends on
// itself, directly or through others.

/** What the map needs to know about a skill. */
export type SkillNode = {
  id: string;
  prerequisites: readonly string[];
};

export type SkillMapProblem =
  /** Two skills share an ID. */
  | { kind: "duplicate"; skill: string }
  /** A skill names a prerequisite that isn't in the unit. */
  | { kind: "missing-prerequisite"; skill: string; prerequisite: string }
  /** A skill names the same prerequisite twice. */
  | { kind: "repeated-prerequisite"; skill: string; prerequisite: string }
  /**
   * Skills that depend on each other in a circle: each one is a prerequisite
   * of the next, and the last of the first. One skill alone depends on itself.
   */
  | { kind: "cycle"; skills: string[] };

/** Every problem in a skill map, or an empty list when it's sound. */
export function skillMapProblems(
  skills: readonly SkillNode[],
): SkillMapProblem[] {
  const problems: SkillMapProblem[] = [];
  const byId = new Map<string, SkillNode>();

  for (const skill of skills) {
    if (byId.has(skill.id)) {
      problems.push({ kind: "duplicate", skill: skill.id });
    } else {
      byId.set(skill.id, skill);
    }
  }

  for (const skill of byId.values()) {
    const seen = new Set<string>();
    for (const prerequisite of skill.prerequisites) {
      if (seen.has(prerequisite)) {
        problems.push({
          kind: "repeated-prerequisite",
          skill: skill.id,
          prerequisite,
        });
      }
      seen.add(prerequisite);
      if (!byId.has(prerequisite)) {
        problems.push({
          kind: "missing-prerequisite",
          skill: skill.id,
          prerequisite,
        });
      }
    }
  }

  for (const cycle of findCycles(byId)) {
    problems.push({ kind: "cycle", skills: cycle });
  }
  return problems;
}

/**
 * The circles in the map, found by a depth-first walk along prerequisites:
 * one for each prerequisite that leads back to a skill the walk is still
 * inside. Each is listed from that skill, in the walk's order.
 */
function findCycles(byId: ReadonlyMap<string, SkillNode>): string[][] {
  // A skill is "open" while the walk is inside it, "done" once every skill
  // it depends on has been walked.
  const state = new Map<string, "open" | "done">();
  const path: string[] = [];
  const cycles: string[][] = [];

  function walk(skill: SkillNode): void {
    state.set(skill.id, "open");
    path.push(skill.id);
    for (const id of skill.prerequisites) {
      const prerequisite = byId.get(id);
      if (!prerequisite) continue; // reported as missing
      const seen = state.get(id);
      if (seen === "open") {
        cycles.push(path.slice(path.indexOf(id)));
      } else if (seen === undefined) {
        walk(prerequisite);
      }
    }
    path.pop();
    state.set(skill.id, "done");
  }

  for (const skill of byId.values()) {
    if (!state.has(skill.id)) walk(skill);
  }
  return cycles;
}

/** A skill ID that a unit uses when another unit of its subject already does. */
export type RepeatedSkill = {
  skill: string;
  /** The unit that uses it again, by the name the caller gave it. */
  unit: string;
  /** The first unit that uses it. */
  first: string;
};

/**
 * The skill IDs of a subject's units that an earlier unit, in the given
 * order, already uses. A skill's ID is unique within its subject, across its
 * grades, so it names one skill wherever it's used. A skill listed twice in
 * one unit is a problem of that unit's map, so it isn't reported here.
 */
export function repeatedSkills(
  units: readonly { name: string; skills: readonly Pick<SkillNode, "id">[] }[],
): RepeatedSkill[] {
  const first = new Map<string, string>();
  const repeated: RepeatedSkill[] = [];
  for (const unit of units) {
    for (const skill of new Set(unit.skills.map(({ id }) => id))) {
      const earlier = first.get(skill);
      if (earlier === undefined) {
        first.set(skill, unit.name);
      } else {
        repeated.push({ skill, unit: unit.name, first: earlier });
      }
    }
  }
  return repeated;
}

/**
 * Whether `skill` builds on `prerequisite`, directly or through other skills:
 * what a misconception's review must be, since reviewing a skill helps only
 * with the skills that build on it. Safe on a map with a cycle.
 */
export function dependsOn(
  skills: readonly SkillNode[],
  skill: string,
  prerequisite: string,
): boolean {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const waiting = [...(byId.get(skill)?.prerequisites ?? [])];
  for (let id = waiting.pop(); id !== undefined; id = waiting.pop()) {
    if (id === prerequisite) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    waiting.push(...(byId.get(id)?.prerequisites ?? []));
  }
  return false;
}

/** What the student has shown of a map's skills. No skill is both. */
export type Knowledge = {
  /** The student needs no more of it for now. */
  isKnown: (skill: string) => boolean;
  /** The student got something in it wrong, or hasn't finished it. */
  isWeak: (skill: string) => boolean;
};

/** A skill to take on, and the later one it's needed for, if that's why. */
export type Step = { skill: string; neededFor?: string };

/**
 * What to take on after `after`, the furthest skill the student has learned
 * (or from the start of the map, if it's not given). It heads for:
 *
 *   1. the first skill ahead of it that isn't known;
 *   2. with none left ahead, the first weak skill behind it;
 *   3. then the first one behind it that merely wasn't tried.
 *
 * If that skill builds on others the student doesn't know, they come first
 * (`stepTowards`). So a skill left behind waits until a skill ahead needs it,
 * or until nothing is left ahead. `undefined` when every skill is known.
 */
export function goOnAfter(
  skills: readonly SkillNode[],
  { isKnown, isWeak }: Knowledge,
  after?: string,
): Step | undefined {
  const position = skills.findIndex(({ id }) => id === after);
  const behind = skills.slice(0, position + 1);
  const ahead = skills.slice(position + 1);

  const target =
    ahead.find(({ id }) => !isKnown(id)) ??
    behind.find(({ id }) => isWeak(id)) ??
    behind.find(({ id }) => !isKnown(id));
  return target && stepTowards(skills, isKnown, target.id);
}

/**
 * The first step to `target`, a skill the student doesn't know: the earliest
 * of the skills missing for it whose own prerequisites are all known, or the
 * target itself when none is missing.
 */
export function stepTowards(
  skills: readonly SkillNode[],
  isKnown: Knowledge["isKnown"],
  target: string,
): Step {
  const missing = missingFor(skills, isKnown, target);
  const first = skills.find(
    ({ id, prerequisites }) =>
      missing.includes(id) && prerequisites.every(isKnown),
  );
  return first ? { skill: first.id, neededFor: target } : { skill: target };
}

/**
 * The skills a student should know before `skill` and doesn't: its unknown
 * prerequisites, and theirs. What a known skill builds on isn't looked at:
 * the student has shown they can do without it.
 */
export function missingFor(
  skills: readonly SkillNode[],
  isKnown: Knowledge["isKnown"],
  skill: string,
): string[] {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const missing = new Set<string>();
  const waiting = [skill];
  for (let id = waiting.pop(); id !== undefined; id = waiting.pop()) {
    for (const prerequisite of byId.get(id)?.prerequisites ?? []) {
      if (isKnown(prerequisite) || missing.has(prerequisite)) continue;
      missing.add(prerequisite);
      waiting.push(prerequisite);
    }
  }
  return [...missing];
}

/**
 * The skill to start with, for a student placed in the map rather than going
 * through it: the earliest weak one, wherever it is. With none, the first one
 * after `lastPassed`, the furthest they passed, that they're ready for (every
 * prerequisite known), or else the first one before it.
 */
export function startIn(
  skills: readonly SkillNode[],
  { isKnown, isWeak }: Knowledge,
  lastPassed?: string,
): string | undefined {
  const isReady = ({ id, prerequisites }: SkillNode) =>
    !isKnown(id) && prerequisites.every(isKnown);
  const position = skills.findIndex(({ id }) => id === lastPassed);
  return (
    weakToTakeOn(skills, isWeak)[0] ??
    skills.slice(position + 1).find(isReady)?.id ??
    skills.find(isReady)?.id
  );
}

/**
 * The weak skills that build on no other weak one, in the map's order. That
 * order normally puts a skill after those it needs; if it doesn't, the one
 * needed still comes first.
 */
function weakToTakeOn(
  skills: readonly SkillNode[],
  isWeak: Knowledge["isWeak"],
): string[] {
  const weak = skills.map(({ id }) => id).filter(isWeak);
  return weak.filter((id) => !weak.some((w) => dependsOn(skills, id, w)));
}
