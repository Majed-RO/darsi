// Item templates (ADR 007): how practice questions are made.
//
// A template turns a seed into an item: it chooses the numbers, and the
// question, the answer, the misconceptions, the hints and the worked solution
// follow from them. The same template and seed always give the same item, on
// the phone and on the server, so an answer can be checked again from what the
// attempt stores. A template lives in its skill's `templates.ts`, in a content
// root, and may import only types from here:
//
//   export const addThenMultiply = {
//     id: "add-then-multiply",
//     version: 1,
//     level: 1,
//     reviewed: true,
//     kind: "number",
//     ranges: { a: [2, 9], b: [2, 9], c: [2, 9] },
//     generate: (random) => ({ a: random.int(2, 9), … }),
//     answerOf: ({ a, b, c }) => a + b * c,
//     question: "ما ناتج `{a} + {b} × {c}`؟",
//     …
//   } satisfies ItemTemplate<"a" | "b" | "c">;
//
// Texts are data with placeholders (see item-text.ts), so the build can check
// them. The question, a misconception message, a hint or a step of the worked
// solution may also draw a number line under its text (see number-line.ts).
// A template's version goes up whenever its numbers or its answer change,
// since the server can only re-check an attempt made with the current version.

import { z } from "zod";

import {
  ANSWER_KINDS,
  type Answer,
  type AnswerKind,
  type AnswerOf,
  COMPARE_SIGNS,
  DIDNT_KNOW,
  type Given,
  isAnswerOf,
} from "./answer.ts";
import { idSchema, type Line } from "./content.ts";
import {
  fillText,
  placeholdersOf,
  TextError,
  type TextValues,
} from "./item-text.ts";
import {
  fillNumberLine,
  hiddenPoints,
  namesInNumberLine,
  type NumberLine,
  type NumberLineSpec,
  numberLineSpecSchema,
  revealedNumbers,
} from "./number-line.ts";
import { createRandom, type Random } from "./rng.ts";

export type { Random } from "./rng.ts";

/** Difficulty levels: 1 is easy, 2 medium and 3 hard. */
export const LEVELS = [1, 2, 3] as const;

export type Level = (typeof LEVELS)[number];

// Bounds on what an attempt records of its item, far above anything a skill
// needs: the server sends attempts back to phones in pages that must fit in
// one response (ADR 015), and a template past them would make answers the
// sync refuses, so the build refuses the template instead.

/** The most numbers an item has, and the longest name of one. */
export const MAX_ITEM_NUMBERS = 20;
export const MAX_NUMBER_NAME_LENGTH = 60;

/**
 * The most misconceptions a template names, so an answer that matches
 * several lists at most that many.
 */
export const MAX_TEMPLATE_MISCONCEPTIONS = 20;

/** An item's numbers, by name. */
export type Numbers<Name extends string = string> = {
  readonly [N in Name]: number;
};

/** The name `{answer}` gives a number question's answer, in its solution. */
export const ANSWER_PLACEHOLDER = "answer";

/** A template's text, alone or with a number line drawn under it. */
export type TemplateText =
  string | { text: string; numberLine: NumberLineSpec };

/** A template's text filled with an item's numbers, ready to show. */
export type ItemText = { line: Line; numberLine?: NumberLine };

/** A wrong answer students are known to give, and what to tell them. */
export interface Misconception<Name extends string, A> {
  /**
   * The entry of the subject's misconception library (`misconceptions.ts`)
   * this wrong answer shows, which says what to review. A template names an
   * entry once.
   */
  id: string;
  /** The wrong answer this misconception gives for the item's numbers. */
  answerOf(numbers: Numbers<Name>): A;
  /** What the student is told, as a text with placeholders. */
  message: TemplateText;
}

interface TemplateBase<Name extends string> {
  /** Unique in its skill, in the same form as a skill's ID. */
  id: string;
  /** Goes up whenever the numbers or the answer change. */
  version: number;
  level: Level;
  /**
   * The entry of the subject's exercise pattern library (`patterns.ts`) the
   * question follows. Every template names one once the subject has a
   * library.
   */
  pattern?: string;
  /** Set to true by the person who reviewed every text of the template. */
  reviewed: boolean;
  /** Each number's smallest and largest value, both included. */
  ranges: { readonly [N in Name]: readonly [min: number, max: number] };
  /** Chooses the numbers. It may use only `random`, so a seed gives one item. */
  generate(random: Random): Numbers<Name>;
  /** More named numbers the texts use, computed from the item's numbers. */
  derived?(numbers: Numbers<Name>): Numbers;
  question: TemplateText;
  /** Two hints, each a step closer, never giving the answer away. */
  hints: readonly [TemplateText, TemplateText];
  /** The worked solution, one step per text. */
  solution: readonly TemplateText[];
}

/**
 * The answers a conclusion names, for the kinds that always have the same
 * ones. A choice's are its options.
 */
const CONCLUSION_ANSWERS = {
  "true-false": ["true", "false"],
  compare: COMPARE_SIGNS,
} as const;

type ByKind<Name extends string, K extends AnswerKind> = TemplateBase<Name> & {
  kind: K;
  answerOf(numbers: Numbers<Name>): AnswerOf[K];
  misconceptions: readonly Misconception<Name, AnswerOf[K]>[];
} & (K extends "choice"
    ? {
        /**
         * 2 to 4 texts, without drawings. The answer is an option's
         * position in this list.
         */
        options: readonly string[];
      }
    : { options?: never }) & {
    /**
     * The worked solution's last step, a text for each answer: whether the
     * statement is true, the finished comparison, or why this option is the
     * right one (a list, in the options' order). The other steps serve every
     * answer, so they can't say it. Each text must fit every item with that
     * answer. A number question has none: its steps name the answer.
     */
    conclusion?: K extends keyof typeof CONCLUSION_ANSWERS
      ? Readonly<Record<(typeof CONCLUSION_ANSWERS)[K][number], TemplateText>>
      : K extends "choice"
        ? readonly TemplateText[]
        : never;
  };

/**
 * An item template whose numbers have the given names. Its methods are
 * declared as methods, so a template with named numbers can be used where
 * any template is expected.
 */
export type ItemTemplate<Name extends string = string> = {
  [K in AnswerKind]: ByKind<Name, K>;
}[AnswerKind];

/**
 * One skill's templates, with where the skill is: an entry of the index the
 * content build writes (`@content/templates`), which the app imports.
 */
export type SkillTemplates = {
  curriculum: string;
  subject: string;
  grade: number;
  unit: string;
  skill: string;
  templates: readonly ItemTemplate[];
};

/** A question, made from a template and a seed. */
export type Item = {
  templateId: string;
  templateVersion: number;
  level: Level;
  kind: AnswerKind;
  seed: number;
  numbers: Numbers;
  question: ItemText;
  /** A choice's options, in the order they're shown, each with its position. */
  options?: { index: number; text: Line }[];
};

/** A template that does something it shouldn't, such as a number out of range. */
export class TemplateError extends Error {
  override name = "TemplateError";
}

// ---------------------------------------------------------------------------
// Making an item

/**
 * Makes the item a seed gives.
 *
 * @throws {TemplateError} if the template's numbers don't match its ranges.
 * @throws {TextError} if its question or options can't be filled, or the
 * question's number line can't be drawn.
 */
export function generateItem(template: ItemTemplate, seed: number): Item {
  const random = createRandom(seed);
  const numbers = template.generate(random);
  checkNumbers(template, numbers);
  const values = textValues(template, numbers);
  const item: Item = {
    templateId: template.id,
    templateVersion: template.version,
    level: template.level,
    kind: template.kind,
    seed,
    numbers,
    question: fillItemText(template.question, values),
  };
  if (template.kind === "choice") {
    item.options = shuffled(template.options.length, random).map((index) => ({
      index,
      text: fillText(template.options[index] ?? "", values),
    }));
  }
  return item;
}

/** Every number named in the ranges, each whole and within its range. */
function checkNumbers(template: ItemTemplate, numbers: Numbers): void {
  const names = Object.keys(template.ranges);
  for (const name of Object.keys(numbers)) {
    if (!names.includes(name)) {
      throw new TemplateError(
        `${template.id}: the number "${name}" has no range`,
      );
    }
  }
  for (const name of names) {
    const value = numbers[name];
    const [min, max] = template.ranges[name] ?? [0, 0];
    if (!Number.isSafeInteger(value) || Object.is(value, -0)) {
      throw new TemplateError(
        `${template.id}: "${name}" is ${value}, not a whole number`,
      );
    }
    if ((value as number) < min || (value as number) > max) {
      throw new TemplateError(
        `${template.id}: "${name}" is ${value}, outside ${min} to ${max}`,
      );
    }
  }
}

/** The positions 0 to `count` − 1 in a random order (Fisher–Yates). */
function shuffled(count: number, random: Random): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = random.int(0, i);
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return order;
}

/** The numbers a template's texts may name: its own, derived, and the answer. */
function textValues(template: ItemTemplate, numbers: Numbers): TextValues {
  const derived = template.derived?.(numbers) ?? {};
  for (const name of Object.keys(derived)) {
    if (Object.hasOwn(numbers, name) || name === ANSWER_PLACEHOLDER) {
      throw new TemplateError(
        `${template.id}: a derived number reuses the name "${name}"`,
      );
    }
  }
  const values: Record<string, number> = { ...numbers, ...derived };
  if (template.kind === "number")
    values[ANSWER_PLACEHOLDER] = template.answerOf(numbers);
  return values;
}

/**
 * One of a template's texts, filled with an item's numbers, with its number
 * line if it has one.
 *
 * @throws {TextError} if the text can't be filled or its line can't be drawn.
 */
export function itemText(
  template: ItemTemplate,
  numbers: Numbers,
  text: TemplateText,
): ItemText {
  return fillItemText(text, textValues(template, numbers));
}

/**
 * The worked solution's steps for an item, not filled yet: the template's,
 * then its conclusion for the item's answer, if it has one.
 */
export function solutionSteps(
  template: ItemTemplate,
  numbers: Numbers,
): readonly TemplateText[] {
  // A list's entries are looked up by their position, as text too.
  const conclusion = template.conclusion as
    Readonly<Record<string, TemplateText>> | undefined;
  const last = conclusion?.[String(template.answerOf(numbers))];
  return last === undefined ? template.solution : [...template.solution, last];
}

function fillItemText(text: TemplateText, values: TextValues): ItemText {
  if (typeof text === "string") return { line: fillText(text, values) };
  return {
    line: fillText(text.text, values),
    numberLine: fillNumberLine(text.numberLine, values),
  };
}

// ---------------------------------------------------------------------------
// Checking an answer

export type Checked = {
  correct: boolean;
  /** The misconception a wrong answer shows, when exactly one gives it. */
  misconception?: { id: string };
  /**
   * The misconceptions that all give a wrong answer, when two or more do: the
   * answer is attributed to none of them, but it isn't unmatched either.
   */
  ambiguous?: string[];
};

/**
 * Whether an answer to an item is right, and which misconception it shows.
 * A wrong answer that two or more misconceptions give is attributed to none:
 * nothing tells which belief the student holds, and the wrong one would
 * suggest reviewing the wrong skill. A student who doesn't know isn't right,
 * and shows no misconception.
 */
export function checkAnswer(
  template: ItemTemplate,
  numbers: Numbers,
  given: Given,
): Checked {
  if (given === DIDNT_KNOW) return { correct: false };
  const expected: Answer = template.answerOf(numbers);
  if (given === expected) return { correct: true };
  const misconceptions: readonly Misconception<string, Answer>[] =
    template.misconceptions;
  const matches = misconceptions.filter((m) => m.answerOf(numbers) === given);
  if (matches.length === 0) return { correct: false };
  if (matches.length > 1)
    return { correct: false, ambiguous: matches.map((m) => m.id) };
  return { correct: false, misconception: { id: matches[0]!.id } };
}

/**
 * The misconceptions that give the same wrong answer as another on an
 * item, in groups: on that item, that answer is attributed to none. The
 * template tests report how often this happens. Misconceptions that give
 * the right answer aren't counted, since that answer is simply right.
 */
export function collidingMisconceptions(
  template: ItemTemplate,
  numbers: Numbers,
): string[][] {
  const right = JSON.stringify(template.answerOf(numbers));
  const byAnswer = new Map<string, string[]>();
  const misconceptions: readonly Misconception<string, Answer>[] =
    template.misconceptions;
  for (const m of misconceptions) {
    const key = JSON.stringify(m.answerOf(numbers));
    if (key === right) continue;
    byAnswer.set(key, [...(byAnswer.get(key) ?? []), m.id]);
  }
  return [...byAnswer.values()].filter((ids) => ids.length > 1);
}

// ---------------------------------------------------------------------------
// Checks the build and the template tests run

/**
 * Everything wrong with the item a seed gives: the numbers, the answer and the
 * misconceptions' answers, every text filled, and the same item every time.
 * An empty list means the item is sound.
 */
export function itemProblems(template: ItemTemplate, seed: number): string[] {
  const problems: string[] = [];
  const at = (what: string) => `seed ${seed}: ${what}`;
  let item: Item;
  try {
    item = generateItem(template, seed);
    // Made again, to show the same seed gives the same item.
    if (JSON.stringify(generateItem(template, seed)) !== JSON.stringify(item)) {
      problems.push(at("the same seed gave a different item"));
    }
  } catch (error) {
    return [at(messageOf(error))];
  }

  /** Runs a piece of the template, reporting what it throws. */
  const run = <T>(part: () => T): T | undefined => {
    try {
      return part();
    } catch (error) {
      problems.push(at(messageOf(error)));
      return undefined;
    }
  };
  const checkAnswerValue = (answer: unknown, whose: string) => {
    const valid =
      isAnswerOf(template.kind, answer) &&
      (template.kind !== "choice" ||
        (answer as number) < template.options.length);
    if (!valid)
      problems.push(
        at(`${whose} is ${String(answer)}, not a ${template.kind} answer`),
      );
  };

  // A template that can't give its answer is reported here, once; its
  // conclusion, which depends on the answer, is then left out below.
  const steps =
    run(() => {
      checkAnswerValue(template.answerOf(item.numbers), "the answer");
      return solutionSteps(template, item.numbers);
    }) ?? template.solution;
  const misconceptions: readonly Misconception<string, unknown>[] =
    template.misconceptions;
  for (const m of misconceptions) {
    run(() =>
      checkAnswerValue(
        m.answerOf(item.numbers),
        `the misconception "${m.id}"'s answer`,
      ),
    );
  }

  // Every text but the options, with what its number line may show of the
  // answer: the question may mark it with a point that hides its number,
  // hints and misconception messages may show nothing of it, and the worked
  // solution anything.
  const texts: {
    where: string;
    text: TemplateText;
    may: "mark" | "nothing" | "anything";
  }[] = [
    { where: "the question", text: template.question, may: "mark" },
    ...template.hints.map((text, i) => ({
      where: `hint ${i + 1}`,
      text,
      may: "nothing" as const,
    })),
    ...misconceptions.map((m) => ({
      where: `the misconception "${m.id}"'s message`,
      text: m.message,
      may: "nothing" as const,
    })),
    ...steps.map((text, i) => ({
      where: `step ${i + 1} of the solution`,
      text,
      may: "anything" as const,
    })),
  ];
  const answer = answerShown(template, item.numbers);
  for (const { where, text, may } of texts) {
    let filled: ItemText;
    try {
      filled = itemText(template, item.numbers, text);
    } catch (error) {
      problems.push(at(`${where}: ${messageOf(error)}`));
      continue;
    }
    const line = filled.numberLine;
    if (!line || answer === undefined || may === "anything") continue;
    if (
      revealedNumbers(line).has(answer) ||
      (may === "nothing" && hiddenPoints(line).has(answer))
    ) {
      problems.push(at(`${where}'s number line shows the answer, ${answer}`));
    }
  }
  // The conclusions for the other answers aren't filled, since they needn't
  // fit this item's numbers, but the names they use are checked on every item:
  // a mistake in one for an answer too rare for the seeds tried would
  // otherwise show only as an error on a student's screen.
  if (template.conclusion) {
    const others = Object.entries<TemplateText>(template.conclusion).filter(
      ([, text]) => !steps.includes(text),
    );
    run(() => {
      const values = textValues(template, item.numbers);
      for (const [of, text] of others) {
        for (const name of namesOf(text)) {
          if (Object.hasOwn(values, name)) continue;
          problems.push(
            at(`the conclusion for ${of}: "${name}" names no number`),
          );
        }
      }
    });
  }
  if (item.options) {
    const shown = new Set(
      item.options.map((option) => JSON.stringify(option.text)),
    );
    if (shown.size < item.options.length)
      problems.push(at("two options read the same"));
  }
  return problems;
}

/** The names of the numbers a text uses, in its math and its number line. */
function namesOf(text: TemplateText): Set<string> {
  if (typeof text === "string") return placeholdersOf(text);
  return new Set([
    ...placeholdersOf(text.text),
    ...namesInNumberLine(text.numberLine),
  ]);
}

/**
 * The answer as a number a drawing could show: a number question's answer,
 * or the number a choice's right option shows alone. Undefined for other
 * answers, and for an answer the template fails to give, which `itemProblems`
 * reports on its own.
 */
function answerShown(
  template: ItemTemplate,
  numbers: Numbers,
): number | undefined {
  try {
    if (template.kind === "number") return template.answerOf(numbers);
    if (template.kind !== "choice") return undefined;
    const option = template.options[template.answerOf(numbers)];
    return option === undefined
      ? undefined
      : singleNumber(fillText(option, textValues(template, numbers)));
  } catch {
    return undefined;
  }
}

/** The number a line shows, when it shows one number and nothing else. */
export function singleNumber(line: Line): number | undefined {
  // A bold number still shows only that number.
  const [only, ...rest] = line.flatMap((inline) =>
    inline.type === "strong" ? inline.children : [inline],
  );
  if (rest.length > 0 || only?.type !== "math" || only.tokens.length !== 1)
    return undefined;
  const [token] = only.tokens;
  return token?.type === "number" ? token.value : undefined;
}

/**
 * What's wrong with a skill's templates together: IDs used twice, and levels
 * that don't start at 1 or skip one.
 */
export function skillTemplatesProblems(
  templates: readonly Pick<ItemTemplate, "id" | "level">[],
): string[] {
  const problems: string[] = [];
  if (templates.length === 0) return ["a skill needs at least one template"];
  const ids = new Set<string>();
  for (const { id } of templates) {
    if (ids.has(id)) problems.push(`the template "${id}" is defined twice`);
    ids.add(id);
  }
  const top = topLevel(templates);
  for (const level of LEVELS.filter((l) => l <= top)) {
    if (!templates.some((t) => t.level === level)) {
      problems.push(
        `the levels skip ${level}: a skill's templates start at level 1, with no gap up to level ${top}`,
      );
    }
  }
  return problems;
}

/** A skill's top level: the highest level among its templates. */
export function topLevel(
  templates: readonly Pick<ItemTemplate, "level">[],
): Level {
  return templates.reduce<Level>(
    (top, t) => (t.level > top ? t.level : top),
    1,
  );
}

function messageOf(error: unknown): string {
  if (error instanceof TemplateError || error instanceof TextError)
    return error.message;
  return `the template failed: ${String(error)}`;
}

// ---------------------------------------------------------------------------
// The schema the build checks each template against

const fn = z.custom<(...args: never[]) => unknown>(
  (value) => typeof value === "function",
  "must be a function",
);

/** A text: well formed, with its placeholders spelled right. */
const textSchema = z.string().superRefine((text, ctx) => {
  try {
    placeholdersOf(text);
  } catch (error) {
    ctx.addIssue({ code: "custom", message: messageOf(error) });
  }
});

/** A text that mustn't give the answer away. */
const hidingTextSchema = textSchema.refine((text) => {
  try {
    return !placeholdersOf(text).has(ANSWER_PLACEHOLDER);
  } catch {
    return true; // Reported by textSchema.
  }
}, `only the worked solution may use {${ANSWER_PLACEHOLDER}}`);

/** A number line that mustn't give the answer away by its name. */
const hidingNumberLineSchema = numberLineSpecSchema.refine(
  (spec) => !namesInNumberLine(spec).has(ANSWER_PLACEHOLDER),
  `only the worked solution's number lines may use "${ANSWER_PLACEHOLDER}"`,
);

/**
 * A template's text: a string, or a text with its number line. Its form is
 * chosen by its type, not by a union, so a mistake is reported as itself
 * rather than as "Invalid input".
 */
function templateTextSchema(text: z.ZodType, numberLine: z.ZodType) {
  const withLine = z.strictObject({ text, numberLine });
  return z
    .custom<TemplateText>(() => true)
    .superRefine((value, ctx) => {
      const parsed = (typeof value === "string" ? text : withLine).safeParse(
        value,
      );
      for (const issue of parsed.error?.issues ?? []) {
        ctx.addIssue({
          code: "custom",
          message: issue.message,
          path: issue.path,
        });
      }
    });
}

const anyTemplateText = templateTextSchema(textSchema, numberLineSpecSchema);

/** A template's text that mustn't give the answer away. */
const hidingTemplateText = templateTextSchema(
  hidingTextSchema,
  hidingNumberLineSchema,
);

export const itemTemplateSchema = z
  .strictObject({
    id: idSchema,
    version: z.int().min(1),
    level: z.literal([...LEVELS]),
    pattern: idSchema.optional(),
    reviewed: z.boolean(),
    kind: z.enum(ANSWER_KINDS),
    ranges: z.record(
      z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/),
      z
        .tuple([z.int(), z.int()])
        .refine(([min, max]) => min <= max, "the smallest value comes first"),
    ),
    generate: fn,
    derived: fn.optional(),
    answerOf: fn,
    question: hidingTemplateText,
    options: z.array(hidingTextSchema).min(2).max(4).optional(),
    misconceptions: z
      .array(
        z.strictObject({
          id: idSchema,
          answerOf: fn,
          message: hidingTemplateText,
        }),
      )
      .max(
        MAX_TEMPLATE_MISCONCEPTIONS,
        `a template names at most ${MAX_TEMPLATE_MISCONCEPTIONS} misconceptions`,
      ),
    hints: z.tuple([hidingTemplateText, hidingTemplateText]),
    solution: z.array(anyTemplateText).min(1),
    // Its form depends on the kind, so it's checked below.
    conclusion: z
      .union([z.array(anyTemplateText), z.record(z.string(), anyTemplateText)])
      .optional(),
  })
  .superRefine((template, ctx) => {
    if (ANSWER_PLACEHOLDER in template.ranges) {
      ctx.addIssue({
        code: "custom",
        path: ["ranges", ANSWER_PLACEHOLDER],
        message: `"${ANSWER_PLACEHOLDER}" is the answer's name, not a number's`,
      });
    }
    // An item's numbers are those its ranges name.
    const names = Object.keys(template.ranges);
    if (names.length > MAX_ITEM_NUMBERS) {
      ctx.addIssue({
        code: "custom",
        path: ["ranges"],
        message: `an item has at most ${MAX_ITEM_NUMBERS} numbers`,
      });
    }
    for (const name of names) {
      if (name.length > MAX_NUMBER_NAME_LENGTH) {
        ctx.addIssue({
          code: "custom",
          path: ["ranges", name],
          message: `a number's name has at most ${MAX_NUMBER_NAME_LENGTH} characters`,
        });
      }
    }
    if ((template.kind === "choice") !== (template.options !== undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "a choice has 2 to 4 options, and no other kind has any",
      });
    }
    if (template.conclusion && template.kind === "choice") {
      if (
        !Array.isArray(template.conclusion) ||
        template.conclusion.length !== template.options?.length
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["conclusion"],
          message:
            "a choice's conclusion is a list with a text for each option, in the options' order",
        });
      }
    } else if (template.conclusion) {
      const answers: readonly string[] =
        template.kind === "true-false" || template.kind === "compare"
          ? CONCLUSION_ANSWERS[template.kind]
          : [];
      const given = Object.keys(template.conclusion);
      if (answers.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["conclusion"],
          message: "a number question has no conclusion",
        });
      } else if (
        given.length !== answers.length ||
        !answers.every((answer) => given.includes(answer))
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["conclusion"],
          message: `the conclusion has a text for each answer: ${answers.join(", ")}`,
        });
      }
    }
    const ids = template.misconceptions.map((m) => m.id);
    for (const [i, id] of ids.entries()) {
      if (ids.indexOf(id) !== i) {
        ctx.addIssue({
          code: "custom",
          path: ["misconceptions", i, "id"],
          message: `the misconception "${id}" is named twice: a template names each entry once`,
        });
      }
    }
  });

/** A skill's `templates.ts`: its default export lists the skill's templates. */
export const templatesFileSchema = z
  .array(itemTemplateSchema)
  .min(1, "a skill needs at least one template");
