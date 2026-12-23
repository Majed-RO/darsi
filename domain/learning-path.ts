// The learning path (ADR 016): what Darsi suggests a student does next in a
// unit. One suggestion at a time, with its reason, so a student never has to
// choose between two. It's never forced: every skill stays open.
//
// The first of these that applies:
//
//   1. the unit's starting point (its diagnostic), until it's finished;
//   2. going on with the skill the student last practised, if they don't know
//      it yet. If it builds on a weak skill, what's missing for it comes first;
//   3. the next skill in the unit's order, or first a skill missing for it.
//      One left behind that nothing ahead needs waits for the end.
//
// Example: a unit teaches count → shapes → add → solve, where solve needs
// shapes and add. Sara got count right in the diagnostic, and shapes and add
// wrong. She's sent to shapes, but opens add instead, and masters it. Solve is
// next, and it needs shapes, so she's sent there first, and told why; then to
// solve. If solve didn't need shapes, it would come first, and shapes last.

import {
  diagnosticStage,
  type DiagnosticUnit,
  testedAt,
} from "./diagnostic.ts";
import type { Level } from "./item.ts";
import {
  isKnown,
  isWeak,
  type ProgressAttempt,
  progressIn,
  type UnitProgress,
} from "./mastery.ts";
import {
  goOnAfter,
  type Knowledge,
  missingFor,
  startIn,
  type Step,
  stepTowards,
} from "./skill-map.ts";

/**
 * Why a skill comes next, when it isn't for another one:
 * - `starting-point`: the diagnostic showed a wrong answer in it, and it
 *   hasn't been practised;
 * - `again`: practised before, and not known yet, or no longer;
 * - `new`: never practised.
 */
export type NextReason = "starting-point" | "again" | "new";

export type Suggestion =
  /** The unit's diagnostic: `begun` once a question of it is answered. */
  | { kind: "starting-point"; begun: boolean }
  /** The skill the student was practising. */
  | { kind: "continue"; skill: string }
  | { kind: "next"; skill: string; reason: NextReason }
  /** `neededFor` is the skill they're heading for, which builds on this one. */
  | { kind: "next"; skill: string; reason: "needed"; neededFor: string };

/** A student's progress in a unit, and what to do next in it. */
export type UnitPath = {
  progress: UnitProgress;
  /** Undefined when every skill of the unit is known. */
  suggestion?: Suggestion;
};

/**
 * Where a student is in a unit and what comes next, from their attempts.
 *
 * @param topLevelOf a skill's top level today, from its item templates.
 */
export function pathIn(
  unit: DiagnosticUnit,
  attempts: readonly ProgressAttempt[],
  topLevelOf: (skill: string) => Level,
): UnitPath {
  const progress = progressIn(unit, attempts, topLevelOf);
  const suggestion = suggestionIn(unit, progress, attempts);
  return { progress, ...(suggestion && { suggestion }) };
}

/**
 * What to do next in a unit, or undefined when every skill of it is known.
 *
 * @param progress the student's progress in the unit, from these attempts.
 */
export function suggestionIn(
  unit: DiagnosticUnit,
  progress: UnitProgress,
  attempts: readonly ProgressAttempt[],
): Suggestion | undefined {
  const stage = diagnosticStage(unit, attempts);
  if (stage === "new" || stage === "begun") {
    return { kind: "starting-point", begun: stage === "begun" };
  }

  const { skills } = unit;
  const known = (id: string) => isKnown(progress.skills.get(id));
  const weak = (id: string) => isWeak(progress, id);

  const last = lastPractised(unit, attempts);
  const unfinished = last !== undefined && !known(last) ? last : undefined;
  if (
    unfinished !== undefined &&
    !missingFor(skills, known, unfinished).some(weak)
  ) {
    return { kind: "continue", skill: unfinished };
  }

  const step =
    unfinished !== undefined
      ? stepTowards(skills, known, unfinished)
      : nextStep(unit, progress, attempts, { isKnown: known, isWeak: weak });
  if (step === undefined) return undefined;
  const { skill, neededFor } = step;
  if (neededFor !== undefined) {
    return { kind: "next", skill, reason: "needed", neededFor };
  }
  const reason = !weak(skill)
    ? "new"
    : progress.skills.get(skill)?.state === "practising"
      ? "again"
      : "starting-point";
  return { kind: "next", skill, reason };
}

/**
 * The earlier skill to suggest to a student who opens `skill`: the first of
 * its direct prerequisites that they don't know. Undefined when there's none,
 * when they know the skill itself, and when it's the one Darsi suggests,
 * which it would then advise against. Undefined too until the starting point
 * is finished: until then nothing is known of the student, so nearly every
 * skill would come with a warning.
 */
export function startWith(
  { skills }: DiagnosticUnit,
  progress: UnitProgress,
  skill: string,
  suggestion: Suggestion | undefined,
): string | undefined {
  if (isKnown(progress.skills.get(skill))) return undefined;
  if (suggestion?.kind === "starting-point") return undefined;
  if (suggestion?.kind === "continue" || suggestion?.kind === "next") {
    if (suggestion.skill === skill) return undefined;
  }
  const needed = skills.find(({ id }) => id === skill)?.prerequisites ?? [];
  return skills.find(
    ({ id }) => needed.includes(id) && !isKnown(progress.skills.get(id)),
  )?.id;
}

/**
 * The skill of the unit the student last chose to practise. A review Darsi
 * suggested isn't one: the student goes back to the skill it was for.
 */
function lastPractised(
  { curriculum, subject, skills }: DiagnosticUnit,
  attempts: readonly ProgressAttempt[],
): string | undefined {
  let last: ProgressAttempt | undefined;
  for (const attempt of attempts) {
    if (
      attempt.kind === "practice" &&
      attempt.curriculum === curriculum &&
      attempt.subject === subject &&
      skills.some(({ id }) => id === attempt.skill) &&
      (last === undefined || isAfter(attempt, last))
    ) {
      last = attempt;
    }
  }
  return last?.skill;
}

/** Whether an answer was given after another; by ID at the same moment. */
function isAfter(a: ProgressAttempt, b: ProgressAttempt): boolean {
  const between = Date.parse(a.answeredAt) - Date.parse(b.answeredAt);
  return between > 0 || (between === 0 && a.id > b.id);
}

/**
 * The next skill: the one to go on to after the furthest skill mastered by
 * practice since the diagnostic, or, if none was, where that says to start.
 * The furthest, not the latest: a student who went back for a skill goes on
 * from where they had reached. Mastery at the very moment of the diagnostic's
 * last answer counts as before it.
 */
function nextStep(
  unit: DiagnosticUnit,
  progress: UnitProgress,
  attempts: readonly ProgressAttempt[],
  knowledge: Knowledge,
): Step | undefined {
  const { skills } = unit;
  const placedAt = Math.max(
    -Infinity,
    ...[...progress.diagnostic.results.keys()].map(
      (id) => testedAt(unit, id, attempts) ?? -Infinity,
    ),
  );
  let furthest: string | undefined;
  let lastPassed: string | undefined;
  for (const { id } of skills) {
    // From the diagnostic, not the skill's state: one mastered before it, and
    // passed in it, stays "mastered".
    if (progress.diagnostic.results.get(id) === "passed") lastPassed = id;
    const skill = progress.skills.get(id);
    if (skill?.state === "mastered" && skill.since > placedAt) furthest = id;
  }
  if (furthest !== undefined) return goOnAfter(skills, knowledge, furthest);
  const skill = startIn(skills, knowledge, lastPassed);
  return skill === undefined ? undefined : { skill };
}
