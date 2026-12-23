// Practice rounds: which question a student gets next, and at which level.
//
// A round is up to 5 questions from one skill, made on the phone from the
// skill's item templates (item.ts). Each template has a difficulty level, from
// 1 (easy) up to the skill's top level, and a round adapts to the student:
//
//   - 2 right answers in a row, each on the first try without a hint, move the
//     student up one level;
//   - an item finally wrong (both tries wrong) moves them down one;
//   - a right answer on the second try, or after a hint, keeps the level and
//     starts the run of right answers again.
//
// The level isn't stored anywhere: it's worked out again from the student's
// saved practice attempts on the skill (reviews included, the diagnostic's
// left out), so a round needs no state of its own, a reload loses nothing,
// and the run carries from one round to the next.
//
// Example: Sara's attempts on a skill with levels 1 to 3 are, item by item,
// right, right (up to 2), wrong twice (down to 1), right. Her next round starts
// at level 1, one right answer into the run, so one more moves her up to 2.

import { encodeAnswer, type Given } from "./answer.ts";
import {
  type Attempt,
  countsTowardMastery,
  isPractice,
  MAX_TRIES,
} from "./attempt.ts";
import { type ContentPlace, samePlace } from "./content.ts";
import {
  type Checked,
  generateItem,
  type Item,
  type ItemTemplate,
  type Level,
} from "./item.ts";

/** The number of questions in a round. */
export const ROUND_LENGTH = 5;

/** Right answers in a row, on the first try without a hint, to move up. */
export const STEP_UP_AFTER = 2;

/** Seeds tried for a question that the round hasn't already had. */
const MAX_DRAWS = 20;

/**
 * How an item ended:
 * - `"clean"`: right on the first try, without a hint;
 * - `"helped"`: right on the second try, or after a hint;
 * - `"wrong"`: wrong on every try.
 */
export type Outcome = "clean" | "helped" | "wrong";

/** Where a student is in a skill: their level, and their run of clean items. */
export type LevelState = { level: Level; run: number };

/** The level a student new to a skill starts at. */
export const FIRST_STATE: LevelState = { level: 1, run: 0 };

/** The fields of an attempt that the round reads. */
export type PastAttempt = Pick<
  Attempt,
  | "kind"
  | "curriculum"
  | "subject"
  | "grade"
  | "unit"
  | "skill"
  | "level"
  | "itemKey"
  | "tryNumber"
  | "hintsBefore"
  | "correct"
  | "misconceptionId"
  | "answeredAt"
>;

/**
 * Why a round's items are given: chosen practice, a review suggested after a
 * repeated mistake, or the review of a skill a week after it was mastered.
 */
export type RoundKind = Exclude<Attempt["kind"], "diagnostic">;

/** What tells one question from another: its template and its numbers. */
export type AskedItem = Pick<Item, "templateId" | "numbers">;

/** A skill's place in the content. */
export type SkillPlace = ContentPlace & { unit: string; skill: string };

/** The level after an item, in a skill whose top level is `top`. */
export function afterItem(
  state: LevelState,
  outcome: Outcome,
  top: Level,
): LevelState {
  switch (outcome) {
    case "clean": {
      const run = state.run + 1;
      if (run < STEP_UP_AFTER) return { level: state.level, run };
      return { level: Math.min(state.level + 1, top) as Level, run: 0 };
    }
    case "helped":
      return { level: state.level, run: 0 };
    case "wrong":
      return { level: Math.max(state.level - 1, 1) as Level, run: 0 };
  }
}

/**
 * How an item ended, from its attempts (all with its item key), or undefined
 * if it hasn't ended: the student left after a wrong first try.
 */
export function outcomeOf(
  attempts: readonly Pick<Attempt, "tryNumber" | "hintsBefore" | "correct">[],
): Outcome | undefined {
  const right = attempts.find((a) => a.correct);
  if (right) return countsTowardMastery(right) ? "clean" : "helped";
  return attempts.some((a) => a.tryNumber >= MAX_TRIES) ? "wrong" : undefined;
}

/**
 * Where a student is in a skill, from their attempts: the practice attempts
 * on that skill, item by item in the order they were answered. An item made
 * at another level than the student's (the content changed since) moves them
 * to that level first. Never above the skill's top level today.
 */
export function levelFromAttempts(
  attempts: readonly PastAttempt[],
  skill: SkillPlace,
  top: Level,
): LevelState {
  let state = FIRST_STATE;
  for (const tries of itemsOf(attempts, skill)) {
    const outcome = outcomeOf(tries);
    if (outcome === undefined) continue;
    const level = Math.min(tries[0]!.level, top) as Level;
    if (level !== state.level) state = { level, run: 0 };
    state = afterItem(state, outcome, top);
  }
  return state;
}

/**
 * A student's practice on a skill, item by item: each item's tries, the
 * items in the order they were first answered. The diagnostic's attempts and
 * other skills' are left out.
 */
export function itemsOf<A extends PastAttempt>(
  attempts: readonly A[],
  skill: SkillPlace,
): A[][] {
  const items = new Map<string, A[]>();
  const sorted = attempts
    .filter((a) => isPractice(a) && onSkill(a, skill))
    .sort((a, b) => Date.parse(a.answeredAt) - Date.parse(b.answeredAt));
  for (const attempt of sorted) {
    const tries = items.get(attempt.itemKey);
    if (tries) tries.push(attempt);
    else items.set(attempt.itemKey, [attempt]);
  }
  return [...items.values()];
}

function onSkill(attempt: PastAttempt, skill: SkillPlace): boolean {
  return (
    samePlace(attempt, skill) &&
    attempt.unit === skill.unit &&
    attempt.skill === skill.skill
  );
}

/**
 * The next question of a round: from a template at the student's level (or
 * the nearest level below that has one), with a new seed, and not a question
 * the round already had, if one can be found in a few draws.
 *
 * @param nextSeed gives a new seed (0 to 2³² − 1) each time it's called: the
 *   phone's random numbers, passed in so this stays pure.
 * @throws {Error} if the skill has no templates, or every draw failed.
 */
export function chooseItem(
  templates: readonly ItemTemplate[],
  level: Level,
  had: readonly AskedItem[],
  nextSeed: () => number,
): Item {
  const atOrBelow = templates.filter((t) => t.level <= level);
  const best = Math.max(...atOrBelow.map((t) => t.level));
  const candidates = atOrBelow.filter((t) => t.level === best);
  if (candidates.length === 0) throw new Error("The skill has no templates");

  let repeat: Item | undefined;
  let failure: unknown;
  for (let draw = 0; draw < MAX_DRAWS; draw++) {
    const template = candidates[nextSeed() % candidates.length]!;
    let item: Item;
    try {
      item = generateItem(template, nextSeed());
    } catch (error) {
      // A template that fails for one seed (the build checks only some) is
      // given another, so the student isn't stopped by it.
      failure = error;
      continue;
    }
    if (!had.some((h) => sameItem(h, item))) return item;
    repeat ??= item;
  }
  // A template with only a few possible questions: repeating one is better
  // than no question.
  if (repeat) return repeat;
  throw new Error("No question could be made", { cause: failure });
}

/** Whether two items ask the same question: one template, the same numbers. */
export function sameItem(a: AskedItem, b: AskedItem): boolean {
  if (a.templateId !== b.templateId) return false;
  const names = Object.keys(a.numbers);
  return (
    names.length === Object.keys(b.numbers).length &&
    names.every((name) => a.numbers[name] === b.numbers[name])
  );
}

/**
 * The attempt an answer becomes: everything the server needs to make the
 * same item again and check the answer itself.
 */
export function attemptFor({
  id,
  studentId,
  kind,
  skill,
  contentVersion,
  item,
  itemKey,
  tryNumber,
  hintsBefore,
  answer,
  checked,
  answeredAt,
}: {
  /** A new UUID for this answer. */
  id: string;
  studentId: string;
  kind: Attempt["kind"];
  skill: SkillPlace;
  contentVersion: string;
  item: Item;
  /** The UUID shared by every try at this item. */
  itemKey: string;
  tryNumber: number;
  hintsBefore: number;
  answer: Given;
  checked: Checked;
  /** When the student answered (ISO 8601, UTC). */
  answeredAt: string;
}): Attempt {
  return {
    id,
    studentId,
    kind,
    curriculum: skill.curriculum,
    subject: skill.subject,
    grade: skill.grade,
    unit: skill.unit,
    contentVersion,
    skill: skill.skill,
    templateId: item.templateId,
    templateVersion: item.templateVersion,
    level: item.level,
    seed: item.seed,
    numbers: { ...item.numbers },
    itemKey,
    tryNumber,
    hintsBefore,
    answer: encodeAnswer(item.kind, answer),
    correct: checked.correct,
    misconceptionId: checked.misconception?.id ?? null,
    ambiguousMisconceptionIds: checked.ambiguous ?? [],
    answeredAt,
  };
}

/** How many of a round's items were right on the first try without a hint. */
export function cleanCount(outcomes: readonly Outcome[]): number {
  return outcomes.filter((outcome) => outcome === "clean").length;
}

/**
 * How a round went, for the summary's encouragement: every item clean, most
 * of them (3 or 4 of 5), or fewer.
 */
export type RoundVerdict = "all" | "most" | "few";

/** Clean items, out of a full round, for "most". */
const MOST = 3;

export function roundVerdict(clean: number): RoundVerdict {
  if (clean >= ROUND_LENGTH) return "all";
  return clean >= MOST ? "most" : "few";
}
