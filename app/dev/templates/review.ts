// What the template review page shows of a template (ADR 007): a few items,
// each with every text filled in, so a person can review the texts as a
// student would see them; and the texts of the subjects' misconception
// libraries.

import type { Answer, CompareSign } from "@/domain/answer";
import type { Line, UnitBundle } from "@/domain/content";
import {
  generateItem,
  type ItemTemplate,
  type ItemText,
  itemProblems,
  itemText,
  type TemplateText,
} from "@/domain/item";
import { fillText } from "@/domain/item-text";
import { isSeed, MAX_SEED } from "@/domain/rng";

/** How many examples of each template the page shows at once. */
export const EXAMPLES = 3;

/** An answer, ready to show. */
export type ShownAnswer =
  | { kind: "number"; value: number }
  | { kind: "compare"; sign: CompareSign }
  | { kind: "true-false"; value: boolean }
  | { kind: "choice"; option: Line };

export type Example =
  | {
      seed: number;
      ok: true;
      /** Each text with its number line, if it has one. */
      question: ItemText;
      /** A choice's options, in the order a student sees them. */
      options?: { text: Line; correct: boolean }[];
      answer: ShownAnswer;
      misconceptions: { id: string; answer: ShownAnswer; message: ItemText }[];
      hints: ItemText[];
      solution: ItemText[];
    }
  /** A template that fails for this seed, with what went wrong. */
  | { seed: number; ok: false; problem: string };

/**
 * One item of a template, with every text. While content is being written,
 * a template can be broken, so a failure is shown rather than thrown. The
 * item first passes the build's own checks, so an answer that can't be shown
 * (say, not a number) is reported here instead of breaking the page.
 */
export function example(template: ItemTemplate, seed: number): Example {
  try {
    const problems = itemProblems(template, seed);
    if (problems.length > 0)
      return { seed, ok: false, problem: problems.join("; ") };
    const item = generateItem(template, seed);
    const fill = (text: TemplateText) => itemText(template, item.numbers, text);
    const shown = (answer: Answer): ShownAnswer => {
      switch (template.kind) {
        case "number":
          return { kind: "number", value: answer as number };
        case "compare":
          return { kind: "compare", sign: answer as CompareSign };
        case "true-false":
          return { kind: "true-false", value: answer as boolean };
        case "choice":
          return {
            kind: "choice",
            option: fill(template.options[answer as number] ?? "").line,
          };
      }
    };
    const right: Answer = template.answerOf(item.numbers);
    return {
      seed,
      ok: true,
      question: item.question,
      ...(item.options && {
        options: item.options.map(({ index, text }) => ({
          text,
          correct: index === right,
        })),
      }),
      answer: shown(right),
      misconceptions: template.misconceptions.map((m) => ({
        id: m.id,
        answer: shown(m.answerOf(item.numbers as never)),
        message: fill(m.message),
      })),
      hints: template.hints.map(fill),
      solution: template.solution.map(fill),
    };
  } catch (error) {
    return { seed, ok: false, problem: String(error) };
  }
}

/** A misconception entry's text (its title or belief), ready to show. */
export function entryLine(text: string): Line {
  return fillText(text, {});
}

/**
 * A skill's title, from any built unit of the subject, since a skill's ID is
 * unique within its subject; its ID when no built unit has it.
 */
export function skillTitle(
  units: readonly UnitBundle[],
  place: { curriculum: string; subject: string },
  skill: string,
): string {
  for (const unit of units) {
    if (
      unit.curriculum !== place.curriculum ||
      unit.subject !== place.subject
    ) {
      continue;
    }
    const found = unit.skills.find(({ id }) => id === skill);
    if (found) return found.title;
  }
  return skill;
}

/** The seeds the page shows from `first`, which the address may give. */
export function exampleSeeds(first: number): number[] {
  return Array.from({ length: EXAMPLES }, (_, i) => first + i).filter(isSeed);
}

/** The first seed the address asks for (`?from=`), or 0. */
export function firstSeed(from: string | string[] | undefined): number {
  const value =
    typeof from === "string" && /^[0-9]+$/.test(from) ? Number(from) : 0;
  return isSeed(value) ? value : 0;
}

/** The first seed of the next examples, going back to 0 after the last. */
export function nextFirstSeed(first: number): number {
  const next = first + EXAMPLES;
  return next > MAX_SEED ? 0 : next;
}
