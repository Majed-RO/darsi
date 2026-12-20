// What a subject's two libraries share (ADR 007): the misconception library
// (misconception-library.ts) and the exercise pattern library
// (exercise-pattern.ts). Each is one file of entries, which item templates
// name by their IDs.

import { z } from "zod";

import { idSchema } from "./content.ts";
import { placeholdersOf } from "./item-text.ts";

/**
 * An entry's text: written like an item's (math in backticks, no digit
 * outside math), with no placeholders, since it belongs to no item.
 */
export const entryTextSchema = z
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

/** A list that names nothing twice; `what` is one of the things it names. */
export function listOnce<T extends z.ZodType<string | number>>(
  item: T,
  what: string,
) {
  return z
    .array(item)
    .refine(
      (items) => new Set(items).size === items.length,
      `${what} is named twice`,
    );
}

/** A library's file: its entries, each defined once; `what` is an entry. */
export function libraryFileSchema<T extends z.ZodType<{ id: string }>>(
  entry: T,
  what: string,
) {
  return z.array(entry).superRefine((entries, ctx) => {
    const ids = entries.map(({ id }) => id);
    for (const [i, id] of ids.entries()) {
      if (ids.indexOf(id) !== i) {
        ctx.addIssue({
          code: "custom",
          path: [i, "id"],
          message: `the ${what} "${id}" is defined twice`,
        });
      }
    }
  });
}

/**
 * What the content build writes of a kind of library: each subject's, for
 * the subjects that have one.
 */
export function librariesSchema<T extends z.ZodType>(entry: T) {
  return z.array(
    z.strictObject({
      curriculum: idSchema,
      subject: idSchema,
      entries: z.array(entry),
    }),
  );
}

type SubjectPlace = { curriculum: string; subject: string };

type Library<Entry> = SubjectPlace & { entries: readonly Entry[] };

/** The entries of a subject's library, or undefined when it has none. */
export function libraryEntries<Entry>(
  libraries: readonly Library<Entry>[],
  place: SubjectPlace,
): readonly Entry[] | undefined {
  return libraries.find(
    (library) =>
      library.curriculum === place.curriculum &&
      library.subject === place.subject,
  )?.entries;
}

/** The entry an ID names in a subject's library, if there is one. */
export function findEntry<Entry extends { id: string }>(
  libraries: readonly Library<Entry>[],
  place: SubjectPlace,
  id: string,
): Entry | undefined {
  return libraryEntries(libraries, place)?.find((entry) => entry.id === id);
}
