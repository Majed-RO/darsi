// What a stored answer says about the content came from a phone, and the server
// keeps it even when it doesn't recognize it (ADR 015): a unit's ID that fits
// the format can be any word or number, a sign-in code among them. So the
// report (ADR 022) prints only names it finds in today's content, and tells
// the others apart by a number.

import type { UnitBundle } from "../../domain/content.ts";
import type { SkillTemplates } from "../../domain/item.ts";
import type { MisconceptionLibrary } from "../../domain/misconception-library.ts";
import type { StoredAnswer } from "./answers.ts";

export type KnownContent = {
  units: readonly UnitBundle[];
  templates: readonly SkillTemplates[];
  misconceptions: readonly MisconceptionLibrary[];
};

type InSubject = { curriculum: string; subject: string };

const sameSubject = (a: InSubject, b: InSubject) =>
  a.curriculum === b.curriculum && a.subject === b.subject;

/**
 * The answers with every name that today's content doesn't have replaced by
 * one such as "unknown skill 1": the same name gets the same number, so
 * nothing is mixed up or left out. A replaced name has spaces, which no ID of
 * the content has.
 */
export function withKnownNames(
  answers: readonly StoredAnswer[],
  { units, templates, misconceptions }: KnownContent,
): StoredAnswer[] {
  const numbered = numberer();
  return answers.map((answer) => {
    const { curriculum, subject, grade } = answer;
    const place = [curriculum, subject];
    const own = units.filter((u) => sameSubject(u, answer));
    const unit = own.find((u) => u.grade === grade && u.unit === answer.unit);
    // A skill's ID is unique within its subject, so it's known in any unit.
    const skill = own.some((u) => u.skills.some((s) => s.id === answer.skill));
    const template = templates.some(
      (s) =>
        sameSubject(s, answer) &&
        s.skill === answer.skill &&
        s.templates.some((t) => t.id === answer.templateId),
    );
    const entries =
      misconceptions.find((l) => sameSubject(l, answer))?.entries ?? [];
    const misconception = (id: string) =>
      entries.some((e) => e.id === id)
        ? id
        : numbered("unknown misconception", ...place, id);
    return {
      ...answer,
      ...(own.length === 0 && {
        curriculum: "unknown curriculum",
        subject: numbered("unknown subject", ...place),
      }),
      unit: unit
        ? answer.unit
        : numbered("unknown unit", ...place, String(grade), answer.unit),
      contentVersion:
        unit?.contentVersion === answer.contentVersion
          ? answer.contentVersion
          : numbered(
              "another version",
              ...place,
              String(grade),
              answer.unit,
              answer.contentVersion,
            ),
      skill: skill
        ? answer.skill
        : numbered("unknown skill", ...place, answer.skill),
      templateId: template
        ? answer.templateId
        : numbered(
            "unknown template",
            ...place,
            answer.skill,
            answer.templateId,
          ),
      misconceptionId:
        answer.misconceptionId === null
          ? null
          : misconception(answer.misconceptionId),
      ambiguousMisconceptionIds:
        answer.ambiguousMisconceptionIds.map(misconception),
    };
  });
}

/** Numbers the names of each kind from 1, as they come. */
function numberer(): (kind: string, ...name: string[]) => string {
  const numbers = new Map<string, Map<string, number>>();
  return (kind, ...name) => {
    const own = numbers.get(kind) ?? new Map<string, number>();
    numbers.set(kind, own);
    const key = name.join("/");
    const number = own.get(key) ?? own.size + 1;
    own.set(key, number);
    return `${kind} ${number}`;
  };
}

/**
 * The answers with their skills and misconceptions named after the subject
 * too, when there are several: two subjects can use one ID for different
 * things, so counting them by it alone would add them together.
 */
export function withSubjectNames(
  answers: readonly StoredAnswer[],
): StoredAnswer[] {
  const prefix = subjectPrefix(answers);
  return answers.map((answer) => {
    const named = (id: string) => prefix(answer) + id;
    return {
      ...answer,
      skill: named(answer.skill),
      misconceptionId:
        answer.misconceptionId === null ? null : named(answer.misconceptionId),
      ambiguousMisconceptionIds: answer.ambiguousMisconceptionIds.map(named),
    };
  });
}

/** What to write before a name: its subject, or nothing if there's only one. */
export function subjectPrefix(
  answers: readonly StoredAnswer[],
): (place: InSubject) => string {
  const several = answers.some((a) => !sameSubject(a, answers[0]!));
  return ({ curriculum, subject }) =>
    several ? `${curriculum}/${subject}/` : "";
}
