// A subject's misconception library (ADR 007): the mistaken beliefs its
// students are known to hold, each written once, in the subject's
// `misconceptions.ts`:
//
//   export default [
//     {
//       id: "added-instead",
//       title: "يجمع بدل أن يضرب",
//       belief: "…",
//       review: ["multiply"],
//       reviewed: true,
//       source: "teaching",
//     },
//   ] satisfies MisconceptionsFile;
//
// An item template recognizes a belief by the wrong answer it gives for the
// template's numbers, says so in a message of its own, and names the entry.
// So one belief is one misconception in every skill and template, and an
// attempt that matched it names the entry. Attempts keep those names, so an
// entry is never deleted and its ID never reused: one that's no longer used
// is marked `retired: true`.

import { z } from "zod";

import { idSchema } from "./content.ts";
import { placeholdersOf } from "./item-text.ts";

/**
 * Where an entry comes from: teaching knowledge, or wrong answers observed
 * in Darsi.
 */
export const MISCONCEPTION_SOURCES = ["teaching", "observed"] as const;

export type MisconceptionSource = (typeof MISCONCEPTION_SOURCES)[number];

/**
 * An entry's text: written like an item's (math in backticks, no digit
 * outside math), with no placeholders, since it belongs to no item.
 */
const entryTextSchema = z
  .string()
  .trim()
  .min(1)
  .superRefine((text, ctx) => {
    if (text === "") return; // Reported as too short.
    try {
      if (placeholdersOf(text).size > 0) {
        ctx.addIssue({
          code: "custom",
          message:
            "an entry's text has no {placeholders}: it belongs to no item",
        });
      }
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });

export const misconceptionEntrySchema = z.strictObject({
  /** Never changed or reused once an attempt may name it. */
  id: idSchema,
  /** A short name for teachers. */
  title: entryTextSchema,
  /** The mistaken belief, described. */
  belief: entryTextSchema,
  /**
   * Skills to suggest reviewing when the misconception repeats. Each must be
   * a prerequisite of every skill that uses the entry, except itself.
   */
  review: z
    .array(idSchema)
    .default([])
    .refine(
      (skills) => new Set(skills).size === skills.length,
      "a skill to review is named twice",
    ),
  /** Set to true by the person who reviewed the entry's texts. */
  reviewed: z.boolean(),
  source: z.enum(MISCONCEPTION_SOURCES),
  /** No template may use a retired entry; it stays for the attempts. */
  retired: z.boolean().default(false),
});

export type MisconceptionEntry = z.output<typeof misconceptionEntrySchema>;

/** `misconceptions.ts`: the subject's library, an entry for each belief. */
export const misconceptionsFileSchema = z
  .array(misconceptionEntrySchema)
  .superRefine((entries, ctx) => {
    const ids = entries.map((entry) => entry.id);
    for (const [i, id] of ids.entries()) {
      if (ids.indexOf(id) !== i) {
        ctx.addIssue({
          code: "custom",
          path: [i, "id"],
          message: `the misconception "${id}" is defined twice`,
        });
      }
    }
  });

export type MisconceptionsFile = z.input<typeof misconceptionsFileSchema>;

/**
 * What the content build writes (`misconceptions.json`): each subject's
 * library, for the subjects that have one.
 */
export const misconceptionLibrariesSchema = z.array(
  z.strictObject({
    curriculum: idSchema,
    subject: idSchema,
    entries: z.array(misconceptionEntrySchema),
  }),
);

export type MisconceptionLibrary = z.output<
  typeof misconceptionLibrariesSchema
>[number];

/** The entry an ID names in a subject's library, if there is one. */
export function findEntry(
  libraries: readonly MisconceptionLibrary[],
  place: { curriculum: string; subject: string },
  id: string,
): MisconceptionEntry | undefined {
  return libraries
    .find(
      (library) =>
        library.curriculum === place.curriculum &&
        library.subject === place.subject,
    )
    ?.entries.find((entry) => entry.id === id);
}

/**
 * The skills an entry suggests reviewing from `skill`: all its review skills
 * but `skill` itself, where the student is already practising it.
 */
export function reviewSkills(
  entry: Pick<MisconceptionEntry, "review">,
  skill: string,
): string[] {
  return entry.review.filter((review) => review !== skill);
}
