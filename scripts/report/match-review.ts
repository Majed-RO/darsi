// The matches as shown on the screen, to judge whether each wrong answer
// really shows the misconception it matched (ADR 022). Unlike the report, this
// holds the questions and the student's answers, so it's never saved: the
// script prints it to a terminal only.

import { decodeAnswer } from "../../domain/answer.ts";
import type { Line } from "../../domain/content.ts";
import {
  generateItem,
  type Item,
  type ItemTemplate,
  type SkillTemplates,
} from "../../domain/item.ts";
import { mathToSource } from "../../domain/math-expression.ts";
import type { MisconceptionLibrary } from "../../domain/misconception-library.ts";
import type { NumberLine } from "../../domain/number-line.ts";
import { inOrder, type StoredAnswer } from "./answers.ts";

export type MatchReviewInput = {
  answers: readonly StoredAnswer[];
  templates: readonly SkillTemplates[];
  misconceptions: readonly MisconceptionLibrary[];
};

/** One text for each answer that matched a misconception, in order. */
export function matchReview({
  answers,
  templates,
  misconceptions,
}: MatchReviewInput): string[] {
  return inOrder(answers)
    .filter((a) => a.misconceptionId !== null)
    .map((answer, i, all) => {
      const entry = misconceptions
        .find(
          (l) =>
            l.curriculum === answer.curriculum && l.subject === answer.subject,
        )
        ?.entries.find((e) => e.id === answer.misconceptionId);
      return [
        `${i + 1} of ${all.length}: ${answer.skill}, level ${answer.level}${answer.kind === "diagnostic" ? ", in the diagnostic" : ""}`,
        ...questionAndAnswer(answer, templates),
        `  Matched:  ${answer.misconceptionId}`,
        ...(entry
          ? [`            ${entry.title}`, `            ${entry.belief}`]
          : []),
      ].join("\n");
    });
}

function questionAndAnswer(
  answer: StoredAnswer,
  templates: readonly SkillTemplates[],
): string[] {
  const template = templates
    .find(
      (s) =>
        s.curriculum === answer.curriculum &&
        s.subject === answer.subject &&
        s.grade === answer.grade &&
        s.unit === answer.unit &&
        s.skill === answer.skill,
    )
    ?.templates.find(
      (t) => t.id === answer.templateId && t.version === answer.templateVersion,
    );
  const item = template && itemOf(template, answer);
  const given = item && givenText(item, answer.answer);
  if (!item || given === undefined) {
    return ["  The question has changed since, so it can't be shown."];
  }
  return [
    `  Question: ${plainText(item.question.line)}`,
    ...(item.question.numberLine
      ? [`  Drawing:  ${drawingText(item.question.numberLine)}`]
      : []),
    `  Answer:   ${given}`,
  ];
}

/** A number line in words, since a question can ask what's marked on it. */
export function drawingText({
  from,
  to,
  step,
  points,
  arcs,
}: NumberLine): string {
  return [
    `number line from ${from} to ${to}, a number every ${step}`,
    ...points.map(
      ({ at, label }) => `point at ${at}${label ? "" : " (number not shown)"}`,
    ),
    ...arcs.map(
      (arc) =>
        `${arc.arrow ? "move" : "distance"} from ${arc.from} to ${arc.to}${arc.label ? "" : " (length not shown)"}`,
    ),
  ].join("; ");
}

/** The question the student had, or undefined if the template makes another. */
function itemOf(
  template: ItemTemplate,
  answer: StoredAnswer,
): Item | undefined {
  let item: Item;
  try {
    item = generateItem(template, answer.seed);
  } catch {
    return undefined;
  }
  const names = Object.keys(item.numbers);
  const same =
    names.length === Object.keys(answer.numbers).length &&
    names.every((name) => item.numbers[name] === answer.numbers[name]);
  return same ? item : undefined;
}

/**
 * A stored answer in words. Only what the template's kind takes is shown: a
 * stored text comes from a phone, and could hold anything, even the codes
 * that control a terminal.
 */
function givenText(item: Item, stored: string): string | undefined {
  const given = decodeAnswer(item.kind, stored);
  if (given === undefined) return undefined;
  if (item.kind !== "choice") return String(given);
  const option = item.options?.find((o) => o.index === given);
  return option && plainText(option.text);
}

/** A line as text, its math as the content writes it: `-5 + 3`. */
export function plainText(line: Line): string {
  return line
    .map((inline) => {
      switch (inline.type) {
        case "text":
          return inline.text;
        case "math":
          return mathToSource(inline.tokens);
        case "strong":
          return plainText(inline.children);
      }
    })
    .join("");
}
