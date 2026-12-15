// Number lines (ADR 011): a drawing that goes with one text of an item
// template (its question, a misconception message, a hint or a step of its
// worked solution), made from the item's numbers.
//
// A template writes the drawing beside its text:
//
//   {
//     text: "ابدأ من `{a}`، وتحرّك نحو الأعداد السالبة.",
//     numberLine: { from: -10, to: 10, step: 2, points: [{ at: "a" }] },
//   }
//
// Its numbers are names of the item's numbers ("a", a derived number, or
// "answer" in the worked solution only) or whole numbers written out. The
// line runs left to right from `from` to `to`, with a tick every `step` (1
// if not given), and every tick shows its number; when the ticks are more
// than 1 apart, small unlabelled marks show the whole numbers between them,
// if they fit. A point shows its number, unless `label` is false, for the
// "which number is marked?" questions: then it must sit on a tick, whose
// number it hides, or on a small mark. An arc joins two numbers and
// shows its length, unless `label` is false; with `arrow`, it's a move from
// `from` to `to`.

import { z } from "zod";

import { TextError, type TextValues } from "./item-text.ts";

/**
 * The most ticks a line may have, so every tick's number fits on a small
 * phone's screen: -6 to 6, or -60 to 60 by tens.
 */
export const MAX_TICKS = 13;

/** One of a drawing's numbers: an item's number by name, or written out. */
export type NumberRef = string | number;

/** A number line as a template writes it. */
export type NumberLineSpec = {
  from: NumberRef;
  to: NumberRef;
  /** The distance between two ticks, 1 if not given. */
  step?: NumberRef;
  points?: readonly {
    at: NumberRef;
    /** Whether the point shows its number; true if not given. */
    label?: boolean;
  }[];
  arcs?: readonly {
    from: NumberRef;
    to: NumberRef;
    /** Whether the arc shows its length; true if not given. */
    label?: boolean;
    /** Whether it's a move from `from` to `to`, drawn with an arrowhead. */
    arrow?: boolean;
  }[];
};

/** A number line filled with an item's numbers, ready to draw. */
export type NumberLine = {
  from: number;
  to: number;
  step: number;
  points: { at: number; label: boolean }[];
  arcs: { from: number; to: number; label: boolean; arrow: boolean }[];
};

const NAME = /^[A-Za-z][A-Za-z0-9]*$/;

const refSchema = z.union([
  z.int(),
  z.string().regex(NAME, "a number's name: a letter, then letters and digits"),
]);

export const numberLineSpecSchema = z.strictObject({
  from: refSchema,
  to: refSchema,
  step: refSchema.optional(),
  points: z
    .array(z.strictObject({ at: refSchema, label: z.boolean().optional() }))
    .optional(),
  arcs: z
    .array(
      z.strictObject({
        from: refSchema,
        to: refSchema,
        label: z.boolean().optional(),
        arrow: z.boolean().optional(),
      }),
    )
    .optional(),
});

/** The names of the item's numbers a drawing uses. */
export function namesInNumberLine(spec: NumberLineSpec): Set<string> {
  const refs: NumberRef[] = [
    spec.from,
    spec.to,
    ...(spec.step === undefined ? [] : [spec.step]),
    ...(spec.points ?? []).map((point) => point.at),
    ...(spec.arcs ?? []).flatMap((arc) => [arc.from, arc.to]),
  ];
  return new Set(refs.filter((ref) => typeof ref === "string"));
}

/**
 * Fills a drawing with an item's numbers, and checks it can be drawn.
 *
 * @throws {TextError} saying what's wrong: a name the item doesn't have, a
 * line that runs the wrong way, isn't a whole number of steps or has too many
 * ticks, a number outside the line, a point without its number between two
 * ticks, two points in one place, or an arc of no length.
 */
export function fillNumberLine(
  spec: NumberLineSpec,
  values: TextValues,
): NumberLine {
  const from = valueOf(spec.from, values, "start");
  const to = valueOf(spec.to, values, "end");
  const step = spec.step === undefined ? 1 : valueOf(spec.step, values, "step");
  if (step < 1) {
    throw new TextError(
      `the number line's step is ${step}: it must be 1 or more`,
    );
  }
  if (from >= to) {
    throw new TextError(
      `the number line runs from ${from} to ${to}: it must run from the smaller number to the larger`,
    );
  }
  // Both ends are safe whole numbers, but the distance between them may not
  // be, and every length on the line is counted from it.
  if (!Number.isSafeInteger(to - from)) {
    throw new TextError(
      `the number line from ${from} to ${to} is too long to draw`,
    );
  }
  if ((to - from) % step !== 0) {
    throw new TextError(
      `the number line from ${from} to ${to} isn't a whole number of steps of ${step}`,
    );
  }
  const ticks = (to - from) / step + 1;
  if (ticks > MAX_TICKS) {
    throw new TextError(
      `the number line from ${from} to ${to} by ${step} has ${ticks} ticks: at most ${MAX_TICKS}, so use a bigger step`,
    );
  }
  const line: NumberLine = { from, to, step, points: [], arcs: [] };

  const onLine = (value: number, what: string) => {
    if (value < from || value > to) {
      throw new TextError(
        `the number line's ${what} is ${value}, outside ${from} to ${to}`,
      );
    }
    return value;
  };
  for (const point of spec.points ?? []) {
    const at = onLine(valueOf(point.at, values, "point"), "point");
    const label = point.label ?? true;
    if (!label && !onTick(line, at) && !smallMarksOf(line).includes(at)) {
      throw new TextError(
        `the number line's point at ${at} hides its number, so it must sit on a tick or a small mark`,
      );
    }
    if (line.points.some((p) => p.at === at)) {
      throw new TextError(`the number line has two points at ${at}`);
    }
    line.points.push({ at, label });
  }
  for (const arc of spec.arcs ?? []) {
    const start = onLine(
      valueOf(arc.from, values, "arc's start"),
      "arc's start",
    );
    const end = onLine(valueOf(arc.to, values, "arc's end"), "arc's end");
    if (start === end) {
      throw new TextError(
        `the number line's arc goes from ${start} to itself: an arc joins two numbers`,
      );
    }
    line.arcs.push({
      from: start,
      to: end,
      label: arc.label ?? true,
      arrow: arc.arrow ?? false,
    });
  }
  return line;
}

function valueOf(ref: NumberRef, values: TextValues, what: string): number {
  if (typeof ref === "number") {
    if (!Number.isSafeInteger(ref)) {
      throw new TextError(
        `the number line's ${what} is ${ref}, not a whole number`,
      );
    }
    return ref + 0; // -0 is 0.
  }
  // Only the values' own names: "toString" names no number.
  const value = Object.hasOwn(values, ref) ? values[ref] : undefined;
  if (value === undefined) {
    throw new TextError(
      `the number line's ${what}, "${ref}", names no number of this item`,
    );
  }
  if (!Number.isSafeInteger(value)) {
    throw new TextError(
      `the number line's ${what}, "${ref}", is ${value}, not a whole number`,
    );
  }
  return value + 0;
}

/** Every tick's number, from left to right. */
export function ticksOf(line: NumberLine): number[] {
  const count = (line.to - line.from) / line.step + 1;
  return Array.from({ length: count }, (_, i) => line.from + i * line.step);
}

/**
 * The longest line, from end to end, whose whole numbers between the ticks
 * get small marks: on a longer one they'd be less than about 6 px apart on a
 * phone, and blur together (ui/number-line.tsx's width). So a line by twos
 * or threes has them, and a line by tens has none.
 */
export const MAX_MARKED_SPAN = 45;

/**
 * The whole numbers between the ticks that get a small unlabelled mark, left
 * to right, so a student sees there's a number there and can count to it:
 * all of them, on a line no longer than `MAX_MARKED_SPAN`, so each mark
 * always means one; none on a longer line, or where every number has a tick.
 */
export function smallMarksOf(line: NumberLine): number[] {
  const marks: number[] = [];
  if (line.step === 1 || line.to - line.from > MAX_MARKED_SPAN) return marks;
  for (let n = line.from + 1; n < line.to; n++) {
    if (!onTick(line, n)) marks.push(n);
  }
  return marks;
}

/** Whether a number of the line has a tick. */
export function onTick(line: NumberLine, value: number): boolean {
  return (value - line.from) % line.step === 0;
}

/** Where a number sits along the line: 0 at its start, 1 at its end. */
export function positionOf(line: NumberLine, value: number): number {
  return (value - line.from) / (line.to - line.from);
}

/** An arc's length: the distance between its two numbers. */
export function arcLength(arc: NumberLine["arcs"][number]): number {
  return Math.abs(arc.to - arc.from);
}

/**
 * The numbers a drawing gives away, apart from its ticks' numbers, which only
 * mark the scale: every point that shows its number, both ends of every arc,
 * and the length of every arc that shows it.
 */
export function revealedNumbers(line: NumberLine): Set<number> {
  return new Set([
    ...line.points.filter((p) => p.label).map((p) => p.at),
    ...line.arcs.flatMap((arc) => [arc.from, arc.to]),
    ...line.arcs.filter((arc) => arc.label).map(arcLength),
  ]);
}

/** The numbers marked by a point that hides its number. */
export function hiddenPoints(line: NumberLine): Set<number> {
  return new Set(line.points.filter((p) => !p.label).map((p) => p.at));
}
