// What the template review page shows of a template (ADR 007): a few items,
// each with every text filled in, so a person can review the texts as a
// student would see them; the texts of the subjects' misconception and
// exercise pattern libraries; and how a skill's templates use the patterns.

import type { Answer, CompareSign } from "@/domain/answer";
import { type Line, samePlace, type UnitBundle } from "@/domain/content";
import {
  type ExercisePattern,
  type PatternLibrary,
  patternProblems,
  type Purpose,
  PURPOSES,
} from "@/domain/exercise-pattern";
import {
  type Checked,
  checkAnswer,
  generateItem,
  type ItemTemplate,
  type ItemText,
  itemProblems,
  itemText,
  type SkillTemplates,
  solutionSteps,
  type TemplateText,
  topLevel,
} from "@/domain/item";
import { fillText } from "@/domain/item-text";
import { findEntry, libraryEntries } from "@/domain/library";
import { isSeed, MAX_SEED } from "@/domain/rng";

/** How many examples of each template the page shows at once. */
export const EXAMPLES = 3;

/**
 * A misconception on one example: its wrong answer and message, and whether
 * a student who gives that answer sees the message, as `checkAnswer` decides
 * on the practice screen. It doesn't when the answer is the right one, or
 * when other misconceptions (`with`) give it too, so it's attributed to none.
 */
export type ShownMisconception = {
  id: string;
  answer: ShownAnswer;
  message: ItemText;
  shows:
    | { kind: "message" }
    | { kind: "right-answer" }
    | { kind: "shared"; with: string[] };
};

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
      misconceptions: ShownMisconception[];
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
      misconceptions: template.misconceptions.map((m) => {
        const wrong: Answer = m.answerOf(item.numbers as never);
        return {
          id: m.id,
          answer: shown(wrong),
          message: fill(m.message),
          shows: shows(checkAnswer(template, item.numbers, wrong), m.id),
        };
      }),
      hints: template.hints.map(fill),
      solution: solutionSteps(template, item.numbers).map(fill),
    };
  } catch (error) {
    return { seed, ok: false, problem: String(error) };
  }
}

/** A library entry's text (a misconception's belief, say), ready to show. */
export function entryLine(text: string): Line {
  return fillText(text, {});
}

/** Whether a misconception's own answer, checked, shows its message. */
function shows(checked: Checked, id: string): ShownMisconception["shows"] {
  if (checked.correct) return { kind: "right-answer" };
  if (checked.ambiguous)
    return {
      kind: "shared",
      with: checked.ambiguous.filter((other) => other !== id),
    };
  return { kind: "message" };
}

/** A curriculum's subject, which a library belongs to. */
export type SubjectPlace = { curriculum: string; subject: string };

const sameSubject = (a: SubjectPlace, b: SubjectPlace) =>
  a.curriculum === b.curriculum && a.subject === b.subject;

/**
 * A skill's title, from any built unit of the subject, since a skill's ID is
 * unique within its subject; undefined when no built unit has it.
 */
export function builtSkillTitle(
  units: readonly UnitBundle[],
  place: SubjectPlace,
  skill: string,
): string | undefined {
  for (const unit of units) {
    if (!sameSubject(unit, place)) continue;
    const found = unit.skills.find(({ id }) => id === skill);
    if (found) return found.title;
  }
  return undefined;
}

/** A skill's title, or its ID when no built unit has it. */
export function skillTitle(
  units: readonly UnitBundle[],
  place: SubjectPlace,
  skill: string,
): string {
  return builtSkillTitle(units, place, skill) ?? skill;
}

/** A template, with the exercise pattern it names. */
export type CheckedTemplate = {
  template: ItemTemplate;
  /** The pattern it names, if the library has it, even when it doesn't fit. */
  pattern: ExercisePattern | undefined;
  /** Why the build would refuse its pattern; it follows one only if none. */
  problems: string[];
};

/** A skill's templates, each with its pattern. */
export type CheckedSkill = Omit<SkillTemplates, "templates"> & {
  templates: CheckedTemplate[];
};

/**
 * Every skill's templates, checked against their patterns by the build's own
 * rules. A template's edit shows on the page before any build has checked
 * it, so the page says what the build would refuse, and counts only what it
 * would accept. Like `example`, it reports a broken template's error.
 */
export function checkedSkills(
  skills: readonly SkillTemplates[],
  units: readonly UnitBundle[],
  libraries: readonly PatternLibrary[],
): CheckedSkill[] {
  return skills.map((entry) => {
    const patterns = libraryEntries(libraries, entry) ?? "none";
    const use = {
      skill: entry.skill,
      published: units.some(
        (unit) =>
          samePlace(unit, entry) && unit.unit === entry.unit && unit.published,
      ),
    };
    const problemsOf = (template: ItemTemplate) => {
      try {
        return patternProblems(template, use, patterns);
      } catch (error) {
        return [String(error)];
      }
    };
    return {
      ...entry,
      templates: entry.templates.map((template) => ({
        template,
        pattern:
          template.pattern === undefined
            ? undefined
            : findEntry(libraries, entry, template.pattern),
        problems: problemsOf(template),
      })),
    };
  });
}

export type PurposeMix = {
  /** How many of the skill's templates serve each purpose that has any. */
  counts: { purpose: Purpose; count: number }[];
  /**
   * Whether the top level's templates that follow a pattern are all direct
   * questions. One the build would refuse doesn't hide it.
   */
  directOnlyTop: boolean;
};

/**
 * What a skill's questions are for, by the patterns its templates follow;
 * undefined when none follows one, as in a subject without a library.
 */
export function purposeMix(
  templates: readonly CheckedTemplate[],
): PurposeMix | undefined {
  const following = templates.flatMap(({ template, pattern, problems }) =>
    pattern && problems.length === 0
      ? [{ level: template.level, purpose: pattern.purpose }]
      : [],
  );
  const counts = PURPOSES.map((purpose) => ({
    purpose,
    count: following.filter((t) => t.purpose === purpose).length,
  })).filter(({ count }) => count > 0);
  if (counts.length === 0) return undefined;
  const top = topLevel(templates.map(({ template }) => template));
  const atTop = following.filter(({ level }) => level === top);
  return {
    counts,
    directOnlyTop:
      atTop.length > 0 && atTop.every(({ purpose }) => purpose === "direct"),
  };
}

/**
 * The subject's templates that follow a pattern, each as "skill/template",
 * since a template's ID is unique only in its skill.
 */
export function templatesFollowing(
  skills: readonly CheckedSkill[],
  place: SubjectPlace,
  pattern: string,
): string[] {
  return skills
    .filter((entry) => sameSubject(entry, place))
    .flatMap(({ skill, templates }) =>
      templates
        .filter((t) => t.pattern?.id === pattern && t.problems.length === 0)
        .map(({ template }) => `${skill}/${template.id}`),
    );
}

/** A skill's checked templates, or none when it has no `templates.ts`. */
export function templatesOfSkill(
  skills: readonly CheckedSkill[],
  unit: UnitBundle,
  skill: string,
): CheckedTemplate[] {
  return (
    skills.find(
      (entry) =>
        samePlace(entry, unit) &&
        entry.unit === unit.unit &&
        entry.skill === skill,
    )?.templates ?? []
  );
}

// The IDs of the page's parts, which the address's `#` names. Their pieces
// are joined by "/", which no content ID has (`ID_PATTERN`), so two parts
// never get the same ID: a skill's ID is unique within its subject, and a
// template's within its skill.

/** The ID of a skill's section on the page. */
export function skillSectionId(place: SubjectPlace, skill: string): string {
  return `skill/${place.curriculum}/${place.subject}/${skill}`;
}

/** The ID of a subject's misconception or exercise pattern library. */
export function librarySectionId(
  library: "misconceptions" | "patterns",
  place: SubjectPlace,
): string {
  return `${library}/${place.curriculum}/${place.subject}`;
}

/** The ID of a skill's lesson or second explanation, inside its section. */
export function skillPartId(
  section: string,
  part: "lesson" | "another-way",
): string {
  return `${section}/${part}`;
}

/** The ID of a template, inside its skill's section. */
export function templatePartId(section: string, template: string): string {
  return `${section}/template/${template}`;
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
