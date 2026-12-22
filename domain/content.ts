// The content model (ADR 007): what a content root holds, and what the
// content build turns it into for the app.
//
// A content root is laid out as <curriculum>/<subject>/grade-<n>/<unit>/.
// Curricula, subjects, units and skills are named by their folders, so a
// file can't carry an ID that disagrees with where it is:
//
//   <curriculum>/<subject>/subject.ts           the subject's title
//   …/grade-<n>/grade.ts                        the grade's units, in order
//   …/grade-<n>/<unit>/unit.ts                  the unit and its skills, in order
//   …/grade-<n>/<unit>/skills/<skill>/lesson.md the skill's lesson
//   …/skills/<skill>/another-way.md             optional: a second explanation
//
// The *file* schemas check what authors write. The *bundle* and *catalog*
// schemas describe what the build writes and the app reads: lessons there are
// already compiled to a small tree, so the phone needs no Markdown parser.

import { z } from "zod";

// ---------------------------------------------------------------------------
// Names

/** A folder's name used as an ID: lower case, digits, words joined by "-". */
export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const ID_MAX_LENGTH = 60;

export const idSchema = z.string().regex(ID_PATTERN).max(ID_MAX_LENGTH);

export const MIN_GRADE = 1;
export const MAX_GRADE = 12;

export const gradeSchema = z.int().min(MIN_GRADE).max(MAX_GRADE);

const GRADE_FOLDER = /^grade-([1-9][0-9]?)$/;

/** The grade a folder names ("grade-7" gives 7), or `undefined`. */
export function gradeFromFolder(folder: string): number | undefined {
  const match = GRADE_FOLDER.exec(folder);
  if (!match) return undefined;
  const grade = Number(match[1]);
  return gradeSchema.safeParse(grade).success ? grade : undefined;
}

/** A text an author writes: never empty or only spaces. */
const textSchema = z.string().trim().min(1);

// ---------------------------------------------------------------------------
// Files in a content root

/** `subject.ts`: what a subject folder is called on screen. */
export const subjectFileSchema = z.strictObject({ title: textSchema });

export type SubjectFile = z.input<typeof subjectFileSchema>;

/**
 * `grade.ts`: the grade's units, by folder, in the order they're taught.
 * Optional while the grade has no unit folders.
 */
export const gradeFileSchema = z.strictObject({ units: z.array(idSchema) });

export type GradeFile = z.input<typeof gradeFileSchema>;

/**
 * A prerequisite skill is one from an earlier grade that the unit's own
 * skills build on; students review it when they're missing it.
 */
export const SKILL_KINDS = ["prerequisite", "core"] as const;

export type SkillKind = (typeof SKILL_KINDS)[number];

export const skillEntrySchema = z.strictObject({
  /** The skill's folder under `skills/`. */
  id: idSchema,
  title: textSchema,
  kind: z.enum(SKILL_KINDS),
  /** Skills of the same unit that should be mastered first. */
  prerequisites: z.array(idSchema).default([]),
});

/** The most skills a diagnostic tests, those a wrong answer adds included. */
export const MAX_DIAGNOSTIC_SKILLS = 8;

/** `unit.ts`: the unit and its skills, in the order they're learned. */
export const unitFileSchema = z.strictObject({
  title: textSchema,
  /**
   * Whether students may see the unit. A published unit must have every text
   * reviewed, and only published units are built for production.
   */
  published: z.boolean(),
  skills: z.array(skillEntrySchema).min(1),
  /**
   * The core skills the unit's diagnostic tests first, in the skills' order
   * (ADR 020). A unit without them has no diagnostic.
   */
  diagnostic: z.array(idSchema).max(MAX_DIAGNOSTIC_SKILLS).default([]),
});

export type UnitFile = z.input<typeof unitFileSchema>;
export type UnitData = z.output<typeof unitFileSchema>;

/** The front matter at the top of a `lesson.md`. */
export const lessonFrontMatterSchema = z.strictObject({
  /** Set to true by the person who reviewed the lesson's every text. */
  reviewed: z.boolean(),
  /** What the student will be able to do. */
  objective: textSchema,
  /** One question at the end, with its answer shown on request. */
  check: z.strictObject({ question: textSchema, answer: textSchema }),
});

export type LessonFrontMatter = z.output<typeof lessonFrontMatterSchema>;

/**
 * The front matter of a skill's optional `another-way.md`: a second
 * explanation of the skill, offered to a student who keeps getting its
 * easiest questions wrong. Its objective and quick check are the lesson's.
 */
export const anotherWayFrontMatterSchema = z.strictObject({
  /** Set to true by the person who reviewed the explanation's every text. */
  reviewed: z.boolean(),
});

// ---------------------------------------------------------------------------
// Compiled lessons

/** The signs an expression may use between numbers. */
export const OPERATORS = ["+", "-", "×", "÷", "=", "<", ">"] as const;

export type Operator = (typeof OPERATORS)[number];

/**
 * One piece of an expression, in reading order. A negative number is one
 * token with a negative value; "-" as an operator is always subtraction.
 */
export const mathTokenSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("number"), value: z.int() }),
  z.strictObject({ type: z.literal("operator"), operator: z.enum(OPERATORS) }),
  z.strictObject({ type: z.literal("bracket"), bracket: z.enum(["(", ")"]) }),
  /** An absolute value's bar: the two look the same, so each says its side. */
  z.strictObject({ type: z.literal("bar"), side: z.enum(["open", "close"]) }),
]);

export type MathToken = z.infer<typeof mathTokenSchema>;

/** Text and math, the pieces a line of a lesson is made of. */
const plainInlineSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("text"), text: z.string().min(1) }),
  z.strictObject({
    type: z.literal("math"),
    tokens: z.array(mathTokenSchema).min(1),
  }),
]);

export const inlineSchema = z.union([
  plainInlineSchema,
  z.strictObject({
    type: z.literal("strong"),
    children: z.array(plainInlineSchema).min(1),
  }),
]);

export type Inline = z.infer<typeof inlineSchema>;

const lineSchema = z.array(inlineSchema).min(1);

export type Line = z.infer<typeof lineSchema>;

export const blockSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("paragraph"), children: lineSchema }),
  z.strictObject({ type: z.literal("heading"), children: lineSchema }),
  z.strictObject({
    type: z.literal("list"),
    ordered: z.boolean(),
    items: z.array(lineSchema).min(1),
  }),
  z.strictObject({
    type: z.literal("image"),
    /** The picture itself, as an SVG data URL, so it works offline. */
    src: z.string().startsWith("data:image/svg+xml;base64,"),
    /** What the picture shows, for screen readers. Always given. */
    alt: textSchema,
  }),
]);

export type Block = z.infer<typeof blockSchema>;

/** The explanation of a lesson or a second explanation: at least a block. */
export const bodySchema = z.array(blockSchema).min(1);

export const lessonSchema = z.strictObject({
  objective: lineSchema,
  body: bodySchema,
  check: z.strictObject({ question: lineSchema, answer: lineSchema }),
});

export type Lesson = z.infer<typeof lessonSchema>;

// ---------------------------------------------------------------------------
// What the build writes

/** Where a unit sits in the content root. */
const placeSchema = {
  curriculum: idSchema,
  subject: idSchema,
  grade: gradeSchema,
};

/**
 * A subject and grade of the content, such as Palestine's math, grade 7: what
 * a class's subject points to, and what a student is sent at sign-in.
 */
export type ContentPlace = {
  /** The curriculum's folder, such as "palestine". */
  curriculum: string;
  /** The subject's folder in the curriculum, such as "math". */
  subject: string;
  grade: number;
};

/** Whether two places are the same subject and grade. */
export function samePlace(a: ContentPlace, b: ContentPlace): boolean {
  return (
    a.curriculum === b.curriculum &&
    a.subject === b.subject &&
    a.grade === b.grade
  );
}

/** One unit with its compiled lessons, as the practice app reads it. */
export const unitBundleSchema = z.strictObject({
  ...placeSchema,
  unit: idSchema,
  title: textSchema,
  published: z.boolean(),
  /** A hash of the unit's files: the same files always give the same one. */
  contentVersion: z.string().regex(/^[0-9a-f]{16}$/),
  skills: z
    .array(
      z.strictObject({
        id: idSchema,
        title: textSchema,
        kind: z.enum(SKILL_KINDS),
        prerequisites: z.array(idSchema),
        lesson: lessonSchema,
        /** The skill's second explanation, if it has one. */
        anotherWay: bodySchema.optional(),
      }),
    )
    .min(1),
  /** The skills the unit's diagnostic tests first; none for no diagnostic. */
  diagnostic: z.array(idSchema),
});

export type UnitBundle = z.infer<typeof unitBundleSchema>;

/** Every subject and grade of the content, with the units built for it. */
export const catalogSchema = z.strictObject({
  subjects: z.array(
    z.strictObject({
      ...placeSchema,
      title: textSchema,
      units: z.array(
        z.strictObject({
          unit: idSchema,
          title: textSchema,
          published: z.boolean(),
        }),
      ),
    }),
  ),
});

export type Catalog = z.infer<typeof catalogSchema>;
