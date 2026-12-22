// The server's second check of an answer (ADR 015). The phone checks every
// answer itself, offline; the server makes the item again from its template,
// the template's version and the seed, and checks the answer the same way.
// When the two disagree, or the server can't check, the answer is still
// stored, and flagged (never dropped: it's evidence of what the student did).

import { decodeAnswer, DIDNT_KNOW } from "./answer.ts";
import type { Attempt } from "./attempt.ts";
import {
  checkAnswer,
  generateItem,
  type Item,
  type Numbers,
  type SkillTemplates,
} from "./item.ts";

/** Why an answer is flagged. */
export type RecheckProblem =
  /**
   * The server has no such template: content it doesn't have, such as a
   * draft unit a production build leaves out.
   */
  | "unknown-template"
  /** The template has changed since, so its numbers or answer may have too. */
  | "other-version"
  /** The template, version and seed give the server a different item. */
  | "different-item"
  /** The answer isn't one the template's kind takes, as the phone writes it. */
  | "unreadable-answer"
  /** The server's verdict, or the misconception it sees, differs. */
  | "different-verdict";

export type Recheck = {
  /** The server's verdict, or null when it couldn't check. */
  serverCorrect: boolean | null;
  /** Set when the answer must be flagged. */
  problem?: RecheckProblem;
};

/**
 * Checks an answer again with the server's own copy of the content.
 *
 * @param skills every skill's templates, as the content build lists them.
 */
export function recheckAttempt(
  attempt: Attempt,
  skills: readonly SkillTemplates[],
): Recheck {
  const template = skills
    .find(
      (s) =>
        s.curriculum === attempt.curriculum &&
        s.subject === attempt.subject &&
        s.grade === attempt.grade &&
        s.unit === attempt.unit &&
        s.skill === attempt.skill,
    )
    ?.templates.find((t) => t.id === attempt.templateId);
  if (!template) return { serverCorrect: null, problem: "unknown-template" };
  if (template.version !== attempt.templateVersion) {
    return { serverCorrect: null, problem: "other-version" };
  }

  let item: Item;
  try {
    item = generateItem(template, attempt.seed);
  } catch {
    // A seed the template fails on: the phone draws another seed then, so
    // it can't have shown this item.
    return { serverCorrect: null, problem: "different-item" };
  }
  if (
    item.level !== attempt.level ||
    !sameNumbers(item.numbers, attempt.numbers)
  ) {
    return { serverCorrect: null, problem: "different-item" };
  }

  const given =
    attempt.answer === DIDNT_KNOW
      ? DIDNT_KNOW
      : decodeAnswer(template.kind, attempt.answer);
  if (given === undefined) {
    return { serverCorrect: null, problem: "unreadable-answer" };
  }
  const checked = checkAnswer(template, item.numbers, given);
  const agrees =
    checked.correct === attempt.correct &&
    (checked.misconception?.id ?? null) === attempt.misconceptionId &&
    sameIds(checked.ambiguous ?? [], attempt.ambiguousMisconceptionIds);
  return agrees
    ? { serverCorrect: checked.correct }
    : { serverCorrect: checked.correct, problem: "different-verdict" };
}

function sameNumbers(a: Numbers, b: Numbers): boolean {
  const names = Object.keys(a);
  return (
    names.length === Object.keys(b).length &&
    names.every((name) => Object.hasOwn(b, name) && a[name] === b[name])
  );
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}
