// The learning path (ADR 016): what Darsi suggests a student does next in a
// unit. One suggestion at a time, with its reason, so a student never has to
// choose between two. It's never forced: every skill stays open.
//
// The first of these that applies:
//
//   1. the unit's starting point (its diagnostic), until it's finished;
//   2. going on with the skill the student last practised, if they don't know
//      it yet and nothing it builds on is weak;
//   3. the next skill: a weak one left behind, then the unit's order from the
//      skill they last mastered.
//
// Example: a unit teaches add → subtract → order → multiply, where multiply
// needs only add. Sara got add right in the diagnostic, and subtract and
// multiply wrong. She's sent to subtract; while she practises it, she's told
// to go on with it; once she masters it, order is next, which it opened, and
// multiply waits for its turn.

import {
  diagnosticStage,
  type DiagnosticUnit,
  testedAt,
} from "./diagnostic.ts";
import {
  isKnown,
  isWeak,
  type ProgressAttempt,
  type UnitProgress,
} from "./mastery.ts";
import { dependsOn, goOnAfter, type Knowledge, startIn } from "./skill-map.ts";

/**
 * Why a skill comes next:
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
  | { kind: "next"; skill: string; reason: NextReason };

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
  if (
    last !== undefined &&
    !known(last) &&
    !skills.some(({ id }) => weak(id) && dependsOn(skills, last, id))
  ) {
    return { kind: "continue", skill: last };
  }

  const skill = nextSkill(unit, progress, attempts, {
    isKnown: known,
    isWeak: weak,
  });
  if (skill === undefined) return undefined;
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
 * which it would then advise against.
 */
export function startWith(
  { skills }: DiagnosticUnit,
  progress: UnitProgress,
  skill: string,
  suggestion: Suggestion | undefined,
): string | undefined {
  if (isKnown(progress.skills.get(skill))) return undefined;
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
 * The next skill: the one to go on to after the skill last mastered by
 * practice, or, if none was since the diagnostic, where that says to start.
 */
function nextSkill(
  unit: DiagnosticUnit,
  progress: UnitProgress,
  attempts: readonly ProgressAttempt[],
  knowledge: Knowledge,
): string | undefined {
  const { skills } = unit;
  let mastered: { id: string; since: number } | undefined;
  let lastPassed: string | undefined;
  for (const { id } of skills) {
    const skill = progress.skills.get(id);
    if (skill?.state === "passed") lastPassed = id;
    if (
      skill?.state === "mastered" &&
      (!mastered || skill.since >= mastered.since)
    ) {
      mastered = { id, since: skill.since };
    }
  }
  const placedAt = Math.max(
    -Infinity,
    ...[...progress.diagnostic.results.keys()].map(
      (id) => testedAt(unit, id, attempts) ?? -Infinity,
    ),
  );
  return mastered && mastered.since > placedAt
    ? goOnAfter(skills, knowledge, mastered.id)
    : startIn(skills, knowledge, lastPassed);
}
