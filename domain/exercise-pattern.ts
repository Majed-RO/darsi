// A subject's exercise pattern library (ADR 007): the kinds of question its
// students are asked, each described once, in the subject's `patterns.ts`:
//
//   const book = { title: "…", grade: 3, edition: "…" };
//
//   export default [
//     {
//       id: "missing-factor",
//       skills: ["multiply"],
//       archetype: "يُعطى ناتج الضرب وأحد العددين، ويُطلب العدد الآخر.",
//       purpose: "reasoning",
//       levels: [2, 3],
//       answer: { book: ["number"], darsi: ["number"] },
//       misconceptions: ["added-instead"],
//       variation: { varies: "…", stays: "…", avoid: "…" },
//       source: "book",
//       places: [{ book, lesson: "5-2", pages: [64, 65] }],
//       reviewed: true,
//     },
//   ] satisfies PatternsFile;
//
// A pattern is a question's structure, never a question: a template follows
// it with numbers, situations and words of its own. Each template names its
// pattern, and the build checks that it fits, so the library shows which
// kinds of question a subject covers and which it still lacks. A pattern no
// longer used is marked `retired: true`, not deleted.

import { z } from "zod";

import { ANSWER_KINDS } from "./answer.ts";
import { gradeSchema, idSchema } from "./content.ts";
import { type ItemTemplate, LEVELS } from "./item.ts";
import {
  entryTextSchema,
  librariesSchema,
  libraryFileSchema,
  listOnce,
} from "./library.ts";

/**
 * What a question is for: applying a rule or a definition (direct), using it
 * in a situation (application), thinking about the rule itself (reasoning),
 * or taking several steps or a decision (problem-solving).
 */
export const PURPOSES = [
  "direct",
  "application",
  "reasoning",
  "problem-solving",
] as const;

export type Purpose = (typeof PURPOSES)[number];

/**
 * How a book asks for an answer: as Darsi can, or in a way Darsi can't yet:
 * a word that completes a sentence, an answer with many right values, a list
 * put in order, a question in several parts, something drawn or marked on a
 * picture, or a written explanation.
 */
export const BOOK_FORMATS = [
  ...ANSWER_KINDS,
  "fill-in",
  "open-answer",
  "ordered-list",
  "several-parts",
  "drawing",
  "explanation",
] as const;

export type BookFormat = (typeof BOOK_FORMATS)[number];

/** Where a pattern comes from: books that use it, or Darsi's own. */
export const PATTERN_SOURCES = ["book", "own"] as const;

/** A place in a book where the pattern is used. */
const bookPlaceSchema = z.strictObject({
  book: z.strictObject({
    title: entryTextSchema,
    /** The book's grade, which may be lower than the skill's. */
    grade: gradeSchema,
    edition: entryTextSchema,
  }),
  /** The lesson as the book names it, such as "5-2". */
  lesson: z.string().trim().min(1),
  /** The pages' printed numbers. */
  pages: listOnce(z.int().min(1), "a page").min(1),
});

export const exercisePatternSchema = z
  .strictObject({
    /** Never changed or reused once a template names it. */
    id: idSchema,
    /** The skills it's asked for, some of which may not be written yet. */
    skills: listOnce(idSchema, "a skill").min(1),
    /** The question's structure, in our words: what's given and asked. */
    archetype: entryTextSchema,
    purpose: z.enum(PURPOSES),
    /** The levels its templates may have. */
    levels: listOnce(z.literal([...LEVELS]), "a level").min(1),
    answer: z.strictObject({
      /** How the books ask it; none for Darsi's own pattern. */
      book: listOnce(z.enum(BOOK_FORMATS), "a format").default([]),
      /**
       * The answer kinds Darsi asks it in. None means Darsi can't ask it
       * yet, so no template may follow it.
       */
      darsi: listOnce(z.enum(ANSWER_KINDS), "an answer kind"),
    }),
    /** The entries of the subject's misconception library it can show. */
    misconceptions: listOnce(idSchema, "a misconception").default([]),
    /** The rules for new questions that follow it. */
    variation: z.strictObject({
      varies: entryTextSchema,
      stays: entryTextSchema,
      /** What a template must not take, such as a book's own story. */
      avoid: entryTextSchema.optional(),
    }),
    source: z.enum(PATTERN_SOURCES),
    places: z.array(bookPlaceSchema).default([]),
    /** Set to true by the person who reviewed the pattern. */
    reviewed: z.boolean(),
    /** No template may follow a retired pattern. */
    retired: z.boolean().default(false),
  })
  .superRefine(({ source, places, answer }, ctx) => {
    const fromBook = source === "book";
    const refuse = (path: string[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });
    if (places.length > 0 !== fromBook) {
      refuse(
        ["places"],
        "a book's pattern gives its places in the book, and Darsi's own has none",
      );
    }
    if (answer.book.length > 0 !== fromBook) {
      refuse(
        ["answer", "book"],
        "a book's pattern gives the book's answer formats, and Darsi's own has none",
      );
    }
  });

export type ExercisePattern = z.output<typeof exercisePatternSchema>;

/** `patterns.ts`: the subject's library, an entry for each pattern. */
export const patternsFileSchema = libraryFileSchema(
  exercisePatternSchema,
  "pattern",
);

export type PatternsFile = z.input<typeof patternsFileSchema>;

/**
 * What the content build writes (`patterns.json`): each subject's library,
 * for the subjects that have one.
 */
export const patternLibrariesSchema = librariesSchema(exercisePatternSchema);

export type PatternLibrary = z.output<typeof patternLibrariesSchema>[number];

/**
 * A subject's patterns, or "none" when it has no `patterns.ts`. An empty
 * library is still one, so its subject's templates must name a pattern.
 */
export type SubjectPatterns = readonly ExercisePattern[] | "none";

/**
 * Why a skill's template may not follow the pattern it names, or why it must
 * name one; nothing when all is well. The content build refuses a template
 * for any of these, and the template review page shows them.
 */
export function patternProblems(
  template: Pick<ItemTemplate, "pattern"> & Parameters<typeof misfits>[0],
  { skill, published }: { skill: string; published: boolean },
  patterns: SubjectPatterns,
): string[] {
  const id = template.pattern;
  if (id === undefined) {
    return patterns === "none"
      ? []
      : [
          'it names no pattern: the subject has a patterns.ts, so every template follows one of its patterns (pattern: "…")',
        ];
  }
  const pattern =
    patterns === "none" ? undefined : patterns.find((p) => p.id === id);
  if (!pattern) {
    return [`the pattern "${id}" isn't in the subject's patterns.ts`];
  }
  const problems = misfits(template, skill, pattern).map(
    (problem) => `it doesn't fit the pattern "${id}": ${problem}`,
  );
  if (pattern.retired) {
    problems.push(
      `the pattern "${id}" is retired in patterns.ts, so no template may follow it`,
    );
  }
  if (published && !pattern.reviewed) {
    problems.push(
      `the unit is published, so the pattern "${id}" must be reviewed in patterns.ts (reviewed: true)`,
    );
  }
  return problems;
}

/** What in a skill's template doesn't fit the pattern it names. */
export function misfits(
  template: Pick<ItemTemplate, "kind" | "level"> & {
    misconceptions: readonly { id: string }[];
  },
  skill: string,
  pattern: Pick<
    ExercisePattern,
    "skills" | "levels" | "answer" | "misconceptions"
  >,
): string[] {
  const problems: string[] = [];
  if (!pattern.skills.includes(skill)) {
    problems.push(
      `its skill "${skill}" isn't one of the pattern's (${listed(pattern.skills)})`,
    );
  }
  if (!pattern.levels.includes(template.level)) {
    problems.push(
      `its level ${template.level} isn't one of the pattern's (${listed(pattern.levels)})`,
    );
  }
  if (!pattern.answer.darsi.includes(template.kind)) {
    problems.push(
      `its answer kind "${template.kind}" isn't one Darsi asks the pattern in (${listed(pattern.answer.darsi)})`,
    );
  }
  for (const { id } of template.misconceptions) {
    if (!pattern.misconceptions.includes(id)) {
      problems.push(
        `its misconception "${id}" isn't one of the pattern's: add it there if the pattern can show it`,
      );
    }
  }
  return problems;
}

const listed = (names: readonly (string | number)[]) =>
  names.join(", ") || "none";
