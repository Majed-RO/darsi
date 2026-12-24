// Mastery (ADR 016): where a student is in each skill of a unit, and how that
// is known. Nothing is stored but attempts: everything here is worked out from
// them again, so it's right offline, on another phone, and after the rules or
// the content change.
//
// A skill is mastered when 4 of the student's last 5 answers at its top level
// are right. Only a first try without a hint counts, right or wrong: asking
// for a hint never costs a student anything. Mastery is lost when newer
// answers no longer meet the rule.
//
// The diagnostic (diagnostic.ts) says something too, but with two questions a
// skill it's weak evidence, so its states keep their own names, and the first
// wrong answer in practice ends them.
//
// Example: a skill's top level is 3. Sara's first tries there are right,
// wrong, right, right (3 of 4, not yet), then right: 4 of the last 5, so she
// has mastered it. If her next two are wrong, 3 of the last 5 are right, and
// she's practising it again.

import { type Attempt, countsTowardMastery, isPractice } from "./attempt.ts";
import {
  type Diagnostic,
  type DiagnosticAttempt,
  diagnosticOf,
  type DiagnosticUnit,
  testedAt,
} from "./diagnostic.ts";
import type { Level } from "./item.ts";
import { dependsOn } from "./skill-map.ts";

/** The answers the rule looks at: the student's last ones that count. */
export const MASTERY_WINDOW = 5;

/** How many of them must be right. */
export const MASTERY_RIGHT = 4;

/** Days after a skill is mastered, or passed, before its one review. */
export const REVIEW_AFTER_DAYS = 7;

/** The questions of that review. */
export const REVIEW_LENGTH = 2;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The fields of an attempt that progress is worked out from. */
export type ProgressAttempt = DiagnosticAttempt &
  Pick<Attempt, "level" | "itemKey" | "tryNumber" | "hintsBefore">;

/**
 * Where a student is in a skill:
 * - `not-started`: never practised; the diagnostic may have tested it, with a
 *   wrong answer;
 * - `practising`: practised, and none of the states below;
 * - `mastered`: by practice, and still so;
 * - `passed`: both of the diagnostic's questions right, and no wrong answer
 *   in practice since;
 * - `assumed`: never tested, but a passed skill builds on it, and no wrong
 *   answer in practice since. Probably known, never shown as mastered.
 *
 * `since` is when the state began, in milliseconds.
 */
export type SkillProgress =
  | { state: "not-started" | "practising" | "assumed" }
  | { state: "mastered" | "passed"; since: number };

export type UnitProgress = {
  diagnostic: Diagnostic;
  /** Every skill of the unit, in its order. */
  skills: ReadonlyMap<string, SkillProgress>;
};

/**
 * A student's progress in a unit, from their attempts, in any order.
 *
 * @param topLevelOf a skill's top level today, from its item templates.
 */
export function progressIn(
  unit: DiagnosticUnit,
  attempts: readonly ProgressAttempt[],
  topLevelOf: (skill: string) => Level,
): UnitProgress {
  const diagnostic = diagnosticOf(unit, attempts);
  const practice = practiceBySkill(unit, attempts);
  /** When the diagnostic last tested a skill the student passed. */
  const passedAt = new Map(
    [...diagnostic.results]
      .filter(([, result]) => result === "passed")
      .map(([id]) => [id, testedAt(unit, id, attempts)!]),
  );

  const skills = new Map<string, SkillProgress>();
  for (const { id } of unit.skills) {
    const answers = practice.get(id) ?? [];
    skills.set(id, progressOn(id, answers));
  }
  return { diagnostic, skills };

  function progressOn(
    id: string,
    answers: readonly ProgressAttempt[],
  ): SkillProgress {
    const mastered = masteredSince(answers, topLevelOf(id));
    if (mastered !== undefined) return { state: "mastered", since: mastered };

    const holds = (since: number) =>
      !answers.some((a) => !a.correct && Date.parse(a.answeredAt) > since);
    const passed = passedAt.get(id);
    if (passed !== undefined && holds(passed)) {
      return { state: "passed", since: passed };
    }
    if (diagnostic.assumed.has(id)) {
      // Assumed since the first passed skill that builds on it.
      const since = [...passedAt]
        .filter(([tested]) => dependsOn(unit.skills, tested, id))
        .map(([, at]) => at);
      if (holds(Math.min(...since))) return { state: "assumed" };
    }
    return { state: answers.length > 0 ? "practising" : "not-started" };
  }
}

/**
 * Whether a round of practice made a skill mastered: it's mastered now, the
 * answer that first met the rule is one of the round's, and it wasn't mastered
 * already when the round began. That answer belongs to one round only, so of
 * two rounds open at once, in two tabs, one at most did, even when the rule
 * needed the answers of both.
 *
 * @param attempts all the student's attempts, the round's among them.
 * @param round the keys of the round's questions (`itemKey`).
 */
export function masteredByRound(
  unit: DiagnosticUnit,
  attempts: readonly ProgressAttempt[],
  topLevelOf: (skill: string) => Level,
  skill: string,
  round: ReadonlySet<string>,
): boolean {
  const masteredAt = (given: readonly ProgressAttempt[]) => {
    const progress = progressIn(unit, given, topLevelOf).skills.get(skill);
    return progress?.state === "mastered" ? progress.since : undefined;
  };
  const timeOf = (a: ProgressAttempt) => Date.parse(a.answeredAt);

  const since = masteredAt(attempts);
  const own = attempts.filter((a) => round.has(a.itemKey));
  if (since === undefined || !own.some((a) => timeOf(a) === since)) {
    return false;
  }
  const began = Math.min(...own.map(timeOf));
  return masteredAt(attempts.filter((a) => timeOf(a) < began)) === undefined;
}

/** Whether a student needs no more of a skill for now, on any evidence. */
export function isKnown(progress: SkillProgress | undefined): boolean {
  return (
    progress?.state === "mastered" ||
    progress?.state === "passed" ||
    progress?.state === "assumed"
  );
}

/**
 * Whether a student got something in a skill wrong, or hasn't finished it:
 * practised without knowing it yet, or tested with a wrong answer.
 */
export function isWeak(
  { diagnostic, skills }: UnitProgress,
  skill: string,
): boolean {
  const state = skills.get(skill)?.state;
  return (
    state === "practising" ||
    (state === "not-started" && diagnostic.results.has(skill))
  );
}

/**
 * When a student mastered a skill, by the rule above, if they still do: the
 * time of the answer that first met it, with no answer since that broke it.
 *
 * @param answers the student's practice answers on the skill, in order.
 * @param top the skill's top level. An answer from a higher one, which the
 *   content no longer has, counts too.
 */
function masteredSince(
  answers: readonly ProgressAttempt[],
  top: Level,
): number | undefined {
  const counted = answers.filter(
    (a) => a.level >= top && countsTowardMastery(a),
  );
  let since: number | undefined;
  counted.forEach((answer, i) => {
    const last = counted.slice(Math.max(0, i + 1 - MASTERY_WINDOW), i + 1);
    if (last.filter((a) => a.correct).length < MASTERY_RIGHT) since = undefined;
    else since ??= Date.parse(answer.answeredAt);
  });
  return since;
}

/**
 * The student's practice answers on each skill of a unit's subject, in the
 * order they were given; those given at the same moment go by ID, so every
 * phone reads them alike. A skill's ID is unique within its subject, so its
 * answers count wherever in the subject the skill was when they were given.
 */
function practiceBySkill<A extends ProgressAttempt>(
  unit: Pick<DiagnosticUnit, "curriculum" | "subject">,
  attempts: readonly A[],
): Map<string, A[]> {
  const bySkill = new Map<string, A[]>();
  const sorted = attempts
    .filter(
      (a) =>
        isPractice(a) &&
        a.curriculum === unit.curriculum &&
        a.subject === unit.subject,
    )
    .sort(
      (a, b) =>
        Date.parse(a.answeredAt) - Date.parse(b.answeredAt) ||
        (a.id < b.id ? -1 : 1),
    );
  for (const attempt of sorted) {
    const answers = bySkill.get(attempt.skill);
    if (answers) answers.push(attempt);
    else bySkill.set(attempt.skill, [attempt]);
  }
  return bySkill;
}

/**
 * A skill due for its review, how many of its questions are left, and whether
 * those already answered, if any, were right on the first try without a hint:
 * a review may be left after its first question and finished another day.
 */
export type DueReview = { skill: string; left: number; clean: boolean };

/**
 * The skill due for its review: one that was mastered, or passed in the
 * diagnostic, at least 7 days ago and still is, and whose review since then
 * isn't finished. Each time a skill is mastered brings one review. When
 * several are due, only the one due first is given; the unit's order decides
 * between two due at the same moment.
 *
 * A question of the review is done once it's answered at the skill's top
 * level, right or wrong, with a hint or not: the review is for practising the
 * skill again, and the answers themselves say whether it's still mastered.
 * Only answers given since the review was due count: an offline phone may
 * still show an older review, from before the skill was lost and mastered
 * again on another phone.
 *
 * @param topLevelOf a skill's top level today, as for `progressIn`.
 * @param now the phone's time, in milliseconds.
 */
export function reviewDue(
  unit: DiagnosticUnit,
  { skills }: UnitProgress,
  attempts: readonly ProgressAttempt[],
  topLevelOf: (skill: string) => Level,
  now: number,
): DueReview | undefined {
  const practice = practiceBySkill(unit, attempts);
  let due: (DueReview & { since: number }) | undefined;
  for (const [skill, progress] of skills) {
    if (progress.state !== "mastered" && progress.state !== "passed") continue;
    const { since } = progress;
    const dueAt = since + REVIEW_AFTER_DAYS * DAY_MS;
    if (now < dueAt) continue;
    const answers = (practice.get(skill) ?? []).filter(
      (a) =>
        a.kind === "review" &&
        a.level >= topLevelOf(skill) &&
        Date.parse(a.answeredAt) >= dueAt,
    );
    const left = REVIEW_LENGTH - new Set(answers.map((a) => a.itemKey)).size;
    if (left > 0 && (due === undefined || since < due.since)) {
      // A second try, or one after a hint, never counts toward mastery.
      const clean = answers.every((a) => a.correct && countsTowardMastery(a));
      due = { skill, left, clean, since };
    }
  }
  return due && { skill: due.skill, left: due.left, clean: due.clean };
}

/**
 * What a review showed, once its questions are answered:
 * - `practise`: the skill isn't known any more, so it's to be practised again;
 * - `clean`: every question was right on the first try, without a hint;
 * - `known`: one wasn't, and the skill is still known.
 *
 * @param progress the student's progress in the skill now, the review's
 *   answers included.
 * @param clean whether every question of it was right that way.
 */
export type ReviewResult = "practise" | "clean" | "known";

export function reviewResult(
  progress: SkillProgress | undefined,
  clean: boolean,
): ReviewResult {
  if (!isKnown(progress)) return "practise";
  return clean ? "clean" : "known";
}
