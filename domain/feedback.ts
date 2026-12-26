// Feedback (ADR 019): what a student sees while answering a question, and
// the help a round offers when they struggle.
//
// A question allows two tries. A wrong first answer shows the message of the
// misconception it was attributed to (or a general "try again") and gives a
// second try. A second wrong answer shows its own message, the right answer
// and the worked solution, and the question ends, "finally wrong". Two hints
// come on request, one at a time, until the question ends; an answer given
// after a hint is right, but doesn't count toward mastery.
//
// When a question ends, two more kinds of help may be offered, never forced:
//
//   - reviewing an earlier skill, when the same misconception showed on 2
//     different questions among the student's last 5 on the skill, and its
//     entry in the subject's library names a skill to review: once a round
//     for each misconception;
//   - the skill's second explanation, if it has one, when a question at
//     level 1 ends finally wrong.
//
// Example: Sara answers `4 + 3 × 5` with 12: she added 3 and 5, and is told
// so. She asks for a hint, answers 35, and sees the right answer, 19, with
// the worked solution. She had added instead of multiplying on her previous
// question too, so the end of this one suggests reviewing multiplication.

import { countsTowardMastery, MAX_HINTS, MAX_TRIES } from "./attempt.ts";
import {
  type Checked,
  type ItemTemplate,
  type ItemText,
  itemText,
  type Level,
  type Numbers,
  solutionSteps,
} from "./item.ts";
import {
  type MisconceptionEntry,
  reviewSkills,
} from "./misconception-library.ts";
import {
  itemsOf,
  type Outcome,
  type PastAttempt,
  type SkillPlace,
} from "./practice-round.ts";

/**
 * What a student's last answer to a question showed:
 * - `"try-again"`: wrong, and a second try comes;
 * - `"right"`: the question ends, clean (first try, no hint) or helped;
 * - `"wrong"`: wrong on the last try; the question ends with the right answer
 *   and the worked solution.
 * A wrong answer names the misconception it was attributed to, if any.
 */
export type Shown =
  | { kind: "try-again"; misconception?: string }
  | { kind: "right"; outcome: Exclude<Outcome, "wrong"> }
  | { kind: "wrong"; misconception?: string };

/** Where a question stands. */
export type QuestionState = {
  /** The try the student's next answer is, from 1. */
  tryNumber: number;
  /** The hints shown so far, from 0 to `MAX_HINTS`. */
  hints: number;
  /** What the last answer showed; nothing before the first answer. */
  shown?: Shown;
};

/** A question nobody has answered yet. */
export const NEW_QUESTION: QuestionState = { tryNumber: 1, hints: 0 };

/** How a question ended, or undefined while it goes on. */
export function questionOutcome(question: QuestionState): Outcome | undefined {
  switch (question.shown?.kind) {
    case "right":
      return question.shown.outcome;
    case "wrong":
      return "wrong";
    default:
      return undefined;
  }
}

/** Whether the student may ask for another hint: until the question ends. */
export function canAskHint(question: QuestionState): boolean {
  return questionOutcome(question) === undefined && question.hints < MAX_HINTS;
}

/** The question with one more hint shown, if another may be. */
export function withHint(question: QuestionState): QuestionState {
  return canAskHint(question)
    ? { ...question, hints: question.hints + 1 }
    : question;
}

/**
 * The question after the student answered it, at its `tryNumber`, having
 * seen its `hints`.
 *
 * @throws {Error} if the question has already ended.
 */
export function afterAnswer(
  question: QuestionState,
  checked: Checked,
): QuestionState {
  if (questionOutcome(question) !== undefined)
    throw new Error("The question has already ended");
  if (checked.correct) {
    const clean = countsTowardMastery({
      tryNumber: question.tryNumber,
      hintsBefore: question.hints,
    });
    return {
      ...question,
      shown: { kind: "right", outcome: clean ? "clean" : "helped" },
    };
  }
  const misconception = checked.misconception && {
    misconception: checked.misconception.id,
  };
  if (question.tryNumber < MAX_TRIES) {
    return {
      ...question,
      tryNumber: question.tryNumber + 1,
      shown: { kind: "try-again", ...misconception },
    };
  }
  return { ...question, shown: { kind: "wrong", ...misconception } };
}

// ---------------------------------------------------------------------------
// The texts a question shows, filled with its numbers, each with the number
// line drawn under it, if it has one

/** The hints shown so far. */
export function shownHints(
  template: ItemTemplate,
  numbers: Numbers,
  question: QuestionState,
): ItemText[] {
  return template.hints
    .slice(0, question.hints)
    .map((hint) => itemText(template, numbers, hint));
}

/** What a misconception tells the student, or undefined for none. */
export function misconceptionMessage(
  template: ItemTemplate,
  numbers: Numbers,
  id: string | undefined,
): ItemText | undefined {
  const misconception = template.misconceptions.find((m) => m.id === id);
  return misconception && itemText(template, numbers, misconception.message);
}

/** The worked solution, one text a step. */
export function workedSolution(
  template: ItemTemplate,
  numbers: Numbers,
): ItemText[] {
  return solutionSteps(template, numbers).map((step) =>
    itemText(template, numbers, step),
  );
}

// ---------------------------------------------------------------------------
// Help offered when a question ends

/** The student's questions on a skill looked over for a repeated mistake. */
export const REPEAT_WITHIN = 5;

/** The questions with the same misconception, among them, for a review. */
export const REPEAT_TIMES = 2;

/**
 * The misconceptions a student repeated, as of a question that just ended:
 * those it showed that showed on `REPEAT_TIMES` of the student's last
 * `REPEAT_WITHIN` questions on the skill, itself included. A question counts
 * once for a misconception, however many of its tries showed it, since the
 * same numbers answered wrong twice are one mistake.
 *
 * @param attempts the student's attempts, including the question's own.
 * @param itemKey the question that ended.
 */
export function repeatedMisconceptions(
  attempts: readonly PastAttempt[],
  skill: SkillPlace,
  itemKey: string,
): string[] {
  const recent = itemsOf(attempts, skill).slice(-REPEAT_WITHIN);
  const ended = recent.find((tries) => tries[0]?.itemKey === itemKey);
  if (!ended) return [];
  const shown = recent.map(shownMisconceptions);
  return [...shownMisconceptions(ended)].filter(
    (id) => shown.filter((s) => s.has(id)).length >= REPEAT_TIMES,
  );
}

function shownMisconceptions(tries: readonly PastAttempt[]): Set<string> {
  return new Set(tries.flatMap((a) => a.misconceptionId ?? []));
}

/** Earlier skills to review, and the misconceptions that led to them. */
export type ReviewSuggestion = { skills: string[]; misconceptions: string[] };

/**
 * The review to suggest when a question ends: the skills that the library's
 * entries of the student's repeated misconceptions name, other than the
 * skill itself, or undefined for none. A misconception already suggested in
 * the round isn't suggested again.
 *
 * @param suggested the misconceptions the round has already suggested.
 */
export function reviewSuggestion({
  attempts,
  skill,
  itemKey,
  library,
  suggested,
}: {
  attempts: readonly PastAttempt[];
  skill: SkillPlace;
  itemKey: string;
  /** The subject's misconception library. */
  library: readonly Pick<MisconceptionEntry, "id" | "review">[];
  suggested: readonly string[];
}): ReviewSuggestion | undefined {
  const skills = new Set<string>();
  const misconceptions: string[] = [];
  for (const id of repeatedMisconceptions(attempts, skill, itemKey)) {
    if (suggested.includes(id)) continue;
    const entry = library.find((e) => e.id === id);
    const review = entry ? reviewSkills(entry, skill.skill) : [];
    if (review.length === 0) continue;
    misconceptions.push(id);
    for (const s of review) skills.add(s);
  }
  return misconceptions.length > 0
    ? { skills: [...skills], misconceptions }
    : undefined;
}

/**
 * Whether to offer the skill's second explanation when a question ends:
 * finally wrong at level 1, where nothing easier is left, in a skill that
 * has one.
 */
export function offersAnotherWay(
  question: QuestionState,
  level: Level,
  hasAnotherWay: boolean,
): boolean {
  return hasAnotherWay && level === 1 && questionOutcome(question) === "wrong";
}
