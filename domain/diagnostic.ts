// The diagnostic (ADR 020): a few questions that find where a student should
// start in a unit. It places the student; it isn't an exam and gives no score.
//
// A unit lists the skills it tests first. Each skill gets two questions, one
// at level 1 and one at level 2, without hints or a second try:
//
//   - both right: the student passed the skill;
//   - one right: uncertain;
//   - none right: start here. The later skills that build on it aren't tested,
//     so a student new to the unit answers a few questions, not all of them.
//
// Then, for each listed skill with a wrong answer, its direct prerequisites are
// tested too, until 8 skills have been. A skill never tested whose dependent
// was passed is assumed: probably known, but never shown as mastered.
//
// Nothing is stored but the answers, as attempts of the kind "diagnostic".
// Everything here is worked out from them again, so a diagnostic goes on where
// it stopped, on another phone too.
//
// Example: a unit teaches count → add → multiply, and tests add and multiply.
// Omar gets both questions on add wrong, so multiply isn't tested, and count
// is, since add needs it. He gets both right: he starts at add.

import type { Given } from "./answer.ts";
import type { Attempt } from "./attempt.ts";
import {
  MAX_DIAGNOSTIC_SKILLS,
  samePlace,
  type UnitBundle,
  type UnitData,
} from "./content.ts";
import {
  checkAnswer,
  type Item,
  type ItemTemplate,
  type Level,
  topLevel,
} from "./item.ts";
import { attemptFor, chooseItem } from "./practice-round.ts";
import { dependsOn, type SkillNode } from "./skill-map.ts";

/** The questions each tested skill gets. */
export const QUESTIONS_PER_SKILL = 2;

/**
 * The level of a skill's questions, in order. Level 3 asks for reasoning that
 * one question can't judge fairly, and an easy question with a harder one
 * tells more than two alike.
 */
const QUESTION_LEVELS: readonly Level[] = [1, 2];

/** What the diagnostic needs to know of a unit. */
export type DiagnosticUnit = Pick<
  UnitBundle,
  "curriculum" | "subject" | "grade" | "unit" | "diagnostic"
> & { skills: readonly SkillNode[] };

/** The fields of an attempt that the diagnostic reads. */
export type DiagnosticAttempt = Pick<
  Attempt,
  | "id"
  | "kind"
  | "curriculum"
  | "subject"
  | "grade"
  | "unit"
  | "skill"
  | "templateId"
  | "numbers"
  | "correct"
  | "answeredAt"
>;

/** How a tested skill went: both answers right, one, or none. */
export type SkillResult = "passed" | "uncertain" | "start-here";

export type Diagnostic = {
  /** How many questions the student has answered. */
  answered: number;
  /** The skill of the next question; undefined once it's finished. */
  next?: string;
  /** The result of each skill whose questions are all answered. */
  results: ReadonlyMap<string, SkillResult>;
  /** Skills never tested that a passed skill builds on. */
  assumed: ReadonlySet<string>;
  /**
   * The skill to start with, once it's finished; undefined when every skill
   * of the unit is passed or assumed.
   */
  start?: string;
};

/**
 * Where a student is in a unit's diagnostic, from their attempts. A unit that
 * lists no skills has none: check that before calling.
 */
export function diagnosticOf(
  unit: DiagnosticUnit,
  attempts: readonly DiagnosticAttempt[],
): Diagnostic {
  const { skills } = unit;
  const results = new Map<string, SkillResult>();
  /** Skills with a first answer but not yet a second. */
  const begun = new Set<string>();
  let answered = 0;
  for (const { id } of skills) {
    const answers = answersOn(unit, id, attempts);
    answered += answers.length;
    if (answers.length === QUESTIONS_PER_SKILL) {
      results.set(id, resultOf(answers));
    } else if (answers.length > 0) {
      begun.add(id);
    }
  }
  const assumed = new Set(
    skills
      .map(({ id }) => id)
      .filter(
        (id) =>
          !results.has(id) &&
          !begun.has(id) &&
          [...results].some(
            ([tested, result]) =>
              result === "passed" && dependsOn(skills, tested, id),
          ),
      ),
  );

  const next = nextSkill(unit, results, begun, assumed);
  if (next !== undefined) return { answered, next, results, assumed };
  const start = startingSkill(skills, results, assumed);
  return { answered, results, assumed, ...(start !== undefined && { start }) };
}

/**
 * How far a student is in a unit's diagnostic: `none` when the unit lists no
 * skills, so it has no diagnostic.
 */
export type DiagnosticStage = "none" | "new" | "begun" | "finished";

export function diagnosticStage(
  unit: DiagnosticUnit,
  attempts: readonly DiagnosticAttempt[],
): DiagnosticStage {
  if (unit.diagnostic.length === 0) return "none";
  const { answered, next } = diagnosticOf(unit, attempts);
  if (next === undefined) return "finished";
  return answered === 0 ? "new" : "begun";
}

/**
 * The unit whose diagnostic welcomes a student who opens a subject: the first
 * one that has a diagnostic, until the student has answered a question of any
 * of the subject's units.
 */
export function unitToWelcome<Unit extends DiagnosticUnit>(
  units: readonly Unit[],
  attempts: readonly DiagnosticAttempt[],
): Unit | undefined {
  const stages = units.map((unit) => diagnosticStage(unit, attempts));
  return stages.some((stage) => stage === "begun" || stage === "finished")
    ? undefined
    : units[stages.indexOf("new")];
}

/**
 * The student's answers to a skill's questions, in the order they were given.
 * Two phones that were both offline may have asked more than the skill's
 * questions; the first ones count. Answers given at the same moment go by ID,
 * so every phone counts the same ones, whatever order it reads them in.
 */
function answersOn(
  unit: DiagnosticUnit,
  skill: string,
  attempts: readonly DiagnosticAttempt[],
): DiagnosticAttempt[] {
  return attempts
    .filter(
      (a) =>
        a.kind === "diagnostic" &&
        samePlace(a, unit) &&
        a.unit === unit.unit &&
        a.skill === skill,
    )
    .sort(
      (a, b) =>
        Date.parse(a.answeredAt) - Date.parse(b.answeredAt) ||
        (a.id < b.id ? -1 : 1),
    )
    .slice(0, QUESTIONS_PER_SKILL);
}

function resultOf(answers: readonly DiagnosticAttempt[]): SkillResult {
  const right = answers.filter((a) => a.correct).length;
  if (right === answers.length) return "passed";
  return right === 0 ? "start-here" : "uncertain";
}

/**
 * The next skill to test, or undefined when there's none left. Answers brought
 * from another phone, or a list changed since, can leave a history that this
 * order alone wouldn't make, so the limit comes first, and then a skill
 * already begun.
 */
function nextSkill(
  { skills, diagnostic }: DiagnosticUnit,
  results: ReadonlyMap<string, SkillResult>,
  begun: ReadonlySet<string>,
  assumed: ReadonlySet<string>,
): string | undefined {
  if (results.size >= MAX_DIAGNOSTIC_SKILLS) return undefined;
  const failed = [...results.keys()].filter(
    (id) => results.get(id) === "start-here",
  );
  const canTest = (id: string) =>
    !results.has(id) && !failed.some((f) => dependsOn(skills, id, f));

  const first = [...begun].find(canTest) ?? diagnostic.find(canTest);
  if (first !== undefined) return first;

  // The direct prerequisites of the listed skills with a wrong answer, the
  // unit's earliest first. Those skills' own prerequisites aren't followed.
  const due = new Set(
    skills
      .filter(({ id }) => diagnostic.includes(id) && isWeak(results.get(id)))
      .flatMap(({ prerequisites }) => prerequisites),
  );
  return skills.find(({ id }) => due.has(id) && !assumed.has(id) && canTest(id))
    ?.id;
}

/** Whether a skill was tested, with a wrong answer. */
function isWeak(result: SkillResult | undefined): boolean {
  return result !== undefined && result !== "passed";
}

/**
 * Where to start: the earliest skill with a wrong answer. With none, the first
 * skill after the last one passed that the student is ready for (every
 * prerequisite passed or assumed), so an earlier skill that merely wasn't
 * tested never sends a strong student back; if there's none after it, the
 * first such skill of the unit.
 */
function startingSkill(
  skills: readonly SkillNode[],
  results: ReadonlyMap<string, SkillResult>,
  assumed: ReadonlySet<string>,
): string | undefined {
  const weak = skills
    .map(({ id }) => id)
    .filter((id) => isWeak(results.get(id)));
  // The unit's order normally puts a skill after those it needs; if it
  // doesn't, the one needed still comes first.
  const first = weak.find((id) => !weak.some((w) => dependsOn(skills, id, w)));
  if (first !== undefined) return first;

  const known = (id: string) => results.get(id) === "passed" || assumed.has(id);
  const ready = skills.filter(
    ({ id, prerequisites }) => !known(id) && prerequisites.every(known),
  );
  const lastPassed = skills.findLastIndex(
    ({ id }) => results.get(id) === "passed",
  );
  const after = ready.find((skill) => skills.indexOf(skill) > lastPassed);
  return (after ?? ready[0])?.id;
}

/**
 * The next question on a skill: at level 1, then at level 2 (or the skill's
 * top level, if it's lower), from a template with a typed answer when the
 * level has one, since a typed answer is hard to guess. Never the question
 * already asked, when another can be found.
 *
 * @param templates the skill's item templates.
 * @param nextSeed as for `chooseItem`.
 */
export function diagnosticItem(
  unit: DiagnosticUnit,
  skill: string,
  templates: readonly ItemTemplate[],
  attempts: readonly DiagnosticAttempt[],
  nextSeed: () => number,
): Item {
  const asked = answersOn(unit, skill, attempts);
  const level = Math.min(
    QUESTION_LEVELS[asked.length] ?? 1,
    topLevel(templates),
  ) as Level;
  const atLevel = templates.filter((t) => t.level === level);
  const typed = atLevel.filter((t) => t.kind === "number");
  return chooseItem(typed.length > 0 ? typed : atLevel, level, asked, nextSeed);
}

/** The attempt a diagnostic answer becomes: one try, without a hint. */
export function diagnosticAttempt({
  unit,
  skill,
  template,
  item,
  given,
  ...rest
}: {
  /** A new UUID for this answer. */
  id: string;
  studentId: string;
  unit: Pick<
    UnitBundle,
    "curriculum" | "subject" | "grade" | "unit" | "contentVersion"
  >;
  skill: string;
  /** The template the item was made from. */
  template: ItemTemplate;
  item: Item;
  /** A new UUID for the question. */
  itemKey: string;
  given: Given;
  /** When the student answered (ISO 8601, UTC). */
  answeredAt: string;
}): Attempt {
  return attemptFor({
    ...rest,
    kind: "diagnostic",
    skill: {
      curriculum: unit.curriculum,
      subject: unit.subject,
      grade: unit.grade,
      unit: unit.unit,
      skill,
    },
    contentVersion: unit.contentVersion,
    item,
    tryNumber: 1,
    hintsBefore: 0,
    answer: given,
    checked: checkAnswer(template, item.numbers, given),
  });
}

/**
 * What's wrong with the list of skills a unit's diagnostic tests first: the
 * content build refuses these. Prerequisite skills aren't listed, since a
 * wrong answer leads to them.
 */
export function diagnosticListProblems({
  skills,
  diagnostic,
}: Pick<UnitData, "skills" | "diagnostic">): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  let latest = -1;
  for (const id of diagnostic) {
    const position = skills.findIndex((skill) => skill.id === id);
    if (seen.has(id)) {
      problems.push(`the diagnostic lists "${id}" twice`);
    } else if (position === -1) {
      problems.push(`the diagnostic lists "${id}", which isn't in this unit`);
    } else if (skills[position]!.kind !== "core") {
      problems.push(
        `the diagnostic lists "${id}", a prerequisite skill: it's tested when a wrong answer leads to it`,
      );
    } else if (position < latest) {
      problems.push(
        `the diagnostic lists "${id}" after "${skills[latest]!.id}", which the unit teaches later`,
      );
    }
    seen.add(id);
    latest = Math.max(latest, position);
  }
  return problems;
}
