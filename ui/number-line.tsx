import type { ReactNode } from "react";

import { formatInteger } from "@/domain/digits";
import {
  arcLength,
  type NumberLine,
  positionOf,
  smallMarksOf,
  ticksOf,
} from "@/domain/number-line";
import { ar } from "@/messages/ar";
import { arabicPluralForm } from "@/messages/plural";

import { NumberText } from "./number-text";

// A number line under a text of a practice question (domain/number-line.ts).
// Like every number line, it runs left to right, so its box is `dir="ltr"`
// (ADR 011). An SVG draws the line, the ticks, the points and the arcs; the
// numbers are NumberText, laid over it at the same places, so each negative's
// minus is on the right of its digits, as everywhere else. Every tick shows
// its number under the line, except one under a point that hides it. When
// the ticks are more than 1 apart, small unlabelled marks show the whole
// numbers between them, if they fit, so a student sees there's a number there
// and can count to it.
//
// A point that shows its number also shows it in a bubble above it, beside
// the feet of its arcs, so an arc never crosses it, or under the line where
// it wouldn't fit there, in rows when two would overlap; no bubble leaves the
// drawing. An arc is dashed, its length in a smaller bubble above its top,
// counted in units as the school books do; when lengths' bubbles go in rows,
// each arc rises with its bubble's row, so the higher bubble is over the
// higher arc. A move has an arrowhead at its end and ends on a dot. A
// drawing's moves take turns in purple and orange, each with the point it
// ends at, and where one arc ends and the next starts their feet stand
// apart, so two moves that meet never look like one. Everything else is
// blue, and the line and its numbers are navy.

/** The SVG's width, in its own units; it's drawn as wide as its box. */
const WIDTH = 320;

/** From each end of the SVG to the first or last tick: room for a number. */
const MARGIN = 24;

/** A point's radius. */
const DOT = 5;

/** How far the middle of a point's bubble is above the line. */
const BUBBLE_RISE = 23;

/**
 * How high an arc's top is above its feet, just above its points: a long
 * arc's, and a short arc's at least. In between, it's 0.4 of its width, so a
 * short arc doesn't become a tall loop. An arc whose length is in a higher
 * row rises `ROW_RISE` more for each row.
 */
const ARC_RISE = 32;
const MIN_ARC_RISE = 18;

function riseOf(width: number): number {
  return Math.min(ARC_RISE, Math.max(MIN_ARC_RISE, 0.4 * Math.abs(width)));
}

/** Where an arc's feet are, just above the points they stand on. */
const FEET = DOT + 2;

/** How far a tick and a small mark reach above and below the line. */
const TICK = 5;
const SMALL_MARK = 3;

/**
 * The distance between two whole numbers on a line of a given span, in the
 * SVG's units (about a pixel each on a phone). The domain's
 * `MAX_MARKED_SPAN` keeps small marks at least 6 apart, as a test checks.
 */
export function wholeNumberSpacing(span: number): number {
  return (WIDTH - 2 * MARGIN) / span;
}

/** The line, its ticks and their numbers. */
const NAVY = {
  stroke: "stroke-indigo-900 dark:stroke-indigo-200",
  text: "text-indigo-900 dark:text-indigo-100",
};

type Colour = { fill: string; stroke: string; bubble: string };

/** A move and the point it ends at. */
const PURPLE: Colour = {
  fill: "fill-purple-600 dark:fill-purple-400",
  stroke: "stroke-purple-600 dark:stroke-purple-400",
  bubble:
    "border-purple-400 bg-fuchsia-100 text-purple-900 dark:bg-purple-950 dark:text-purple-100",
};

/** A move after a purple one, so two moves in a drawing never look alike. */
const ORANGE: Colour = {
  fill: "fill-orange-600 dark:fill-orange-400",
  stroke: "stroke-orange-600 dark:stroke-orange-400",
  bubble:
    "border-orange-400 bg-orange-100 text-orange-950 dark:bg-orange-950 dark:text-orange-100",
};

/** The colours a drawing's moves take in turn, in the order it lists them. */
const MOVE_COLOURS = [PURPLE, ORANGE] as const;

/** Any other point or arc. */
const BLUE: Colour = {
  fill: "fill-blue-500 dark:fill-blue-400",
  stroke: "stroke-blue-500 dark:stroke-blue-400",
  bubble:
    "border-blue-400 bg-blue-100 text-indigo-900 dark:bg-blue-950 dark:text-blue-100",
};

/** An arc's colour: a move's turn in `MOVE_COLOURS`, or blue. */
function arcColour(line: NumberLine, index: number): Colour {
  if (!line.arcs[index]?.arrow) return BLUE;
  const before = line.arcs.slice(0, index).filter((arc) => arc.arrow).length;
  return MOVE_COLOURS[before % MOVE_COLOURS.length]!;
}

/**
 * Where a move ends: each is drawn as a point in its move's colour, listed or
 * not, so a move never ends in the air, even where the next one starts.
 */
function moveEnds(line: NumberLine): number[] {
  return [...new Set(line.arcs.filter((arc) => arc.arrow).map(({ to }) => to))];
}

const BUBBLE = "rounded-lg border px-1.5 py-1 font-medium";

/**
 * An arc's length is smaller than a point's number: it says how far, while
 * the numbers are what's read, and it leaves the arcs more room.
 */
const LENGTH_BUBBLE = `${BUBBLE} text-[11px]`;

/**
 * Where a point's bubble goes: above it, or beside its arcs' feet on the
 * other side, so no arc crosses it. A point with arcs on both sides, or whose
 * bubble wouldn't fit beside them inside the drawing, has its bubble under
 * the line instead, in place of its tick's number.
 */
type Side = "above" | "left" | "right" | "under";

/** How each side moves a bubble from the point's place. */
const SIDE_CLASS: Record<Side, string> = {
  above: "-translate-x-1/2",
  under: "-translate-x-1/2",
  right: "translate-x-1.5",
  left: "translate-x-[calc(-100%-0.375rem)]",
};

function sideOf(line: NumberLine, at: number): Side {
  /** Which way each of the point's arcs leaves it: -1 left, 1 right. */
  const ways = new Set(
    line.arcs.flatMap((arc) => {
      if (arc.from === at) return [Math.sign(arc.to - at)];
      if (arc.to === at) return [Math.sign(arc.from - at)];
      return [];
    }),
  );
  if (ways.size === 0) return "above";
  if (ways.size === 2) return "under";
  return ways.has(1) ? "left" : "right";
}

/**
 * Where each shown point's bubble goes. When one bubble wouldn't fit beside
 * its arcs, every bubble beside its arcs goes under the line, so a number
 * and its opposite look alike: a negative's minus alone can make its bubble
 * too wide.
 */
function sidesOf(line: NumberLine, ats: readonly number[]): Map<number, Side> {
  const sides = new Map(ats.map((at) => [at, sideOf(line, at)]));
  const tooWide = [...sides].some(
    ([at, side]) =>
      (side === "left" || side === "right") && !fitsBeside(line, at, side),
  );
  if (tooWide) {
    for (const [at, side] of sides) {
      if (side === "left" || side === "right") sides.set(at, "under");
    }
  }
  return sides;
}

/**
 * Whether a point's bubble fits beside it, on that side, inside the drawing:
 * not on the line's first or last tick, nor near them when its number is
 * long.
 */
function fitsBeside(
  line: NumberLine,
  at: number,
  side: "left" | "right",
): boolean {
  const x = xOf(line, at);
  const reach = BESIDE_GAP + bubbleWidth(formatInteger(at));
  return side === "left" ? x - reach >= 0 : x + reach <= WIDTH;
}

/** A point's colour: the last move that ends at it, or blue. */
function colourOf(line: NumberLine, at: number): Colour {
  const index = line.arcs.findLastIndex((arc) => arc.arrow && arc.to === at);
  return index < 0 ? BLUE : arcColour(line, index);
}

type Layout = {
  height: number;
  lineY: number;
  tickLabelY: number;
  bubbleY: number;
  /** Where each labelled arc's length is shown, by the arc's index. */
  arcLabels: ReadonlyMap<number, { x: number; y: number }>;
  /** Where each shown point's bubble goes, by the point. */
  sides: ReadonlyMap<number, Side>;
  /** Where each bubble under the line is shown, by its point. */
  under: ReadonlyMap<
    number,
    { x: number; y: number; row: number; width: number }
  >;
  /** How high each arc's top is above its feet, by the arc's index. */
  rises: readonly number[];
};

/**
 * How much higher an arc rises for each row its length's bubble is above the
 * nearest one: arcs side by side then differ in height, the higher one with
 * the higher bubble.
 */
const ROW_RISE = 12;

/**
 * The fewest px a unit of the drawing takes on screen: 0.75, in a drawing
 * 240 px wide. The practice screen draws one 248 px wide on a 320 px phone,
 * and 288 px wide on a 360 px one. Bubbles keep their size in px while the
 * drawing shrinks with its box, so they're placed for this scale and keep
 * apart on any phone from 320 px up; on a wider drawing they're only
 * further apart.
 */
const SMALLEST_UNIT = 0.75;

/** A size on screen, in px, in the drawing's units at its smallest. */
function units(px: number): number {
  return px / SMALLEST_UNIT;
}

/**
 * How tall a bubble is, in px: its text's line, 8 px of padding and its
 * border. A point's number is in the text's size (14 px), an arc's length
 * smaller (`LENGTH_BUBBLE`, 11 px).
 */
const POINT_HEIGHT = 24;
const LENGTH_HEIGHT = 21;

/** The same in the drawing's units, at its smallest, as a test checks. */
export const POINT_BUBBLE_HEIGHT = units(POINT_HEIGHT);
export const LENGTH_BUBBLE_HEIGHT = units(LENGTH_HEIGHT);

/** The room kept between two bubbles one above the other, in px. */
const ROW_GAP = 3;

/**
 * Where the arcs' lengths are shown: the top row is above everything else,
 * and each row under it is `ARC_LABEL_ROW` lower.
 */
const ARC_LABEL_Y = units(LENGTH_HEIGHT / 2 + 1.5);
const ARC_LABEL_ROW = units(LENGTH_HEIGHT + ROW_GAP);

/** The room kept between two lengths' bubbles in one row. */
const ARC_LABEL_GAP = 4;

/** How far each row of bubbles under the line is below the one above it. */
const UNDER_ROW = units(POINT_HEIGHT + ROW_GAP);

/**
 * About how wide a bubble is, in the drawing's units: a character is about
 * 7.2 px, plus 14 px of padding and border. Too wide only puts a length's
 * bubble a row higher, or a point's bubble under the line.
 */
export function bubbleWidth(text: string): number {
  return units(text.length * 7.2 + 14);
}

/** The same for an arc's length (`LENGTH_BUBBLE`): 5.7 px, plus 14 px. */
export function lengthWidth(text: string): number {
  return units(text.length * 5.7 + 14);
}

/** The room between a point and a bubble beside it (`SIDE_CLASS`'s 6 px). */
export const BESIDE_GAP = units(6);

/** How many characters a number takes, its minus included. */
function characters(n: number): number {
  return String(Math.abs(n)).length + (n < 0 ? 1 : 0);
}

/** About how wide a tick's number is, in the drawing's units. */
function tickNumberWidth(tick: number): number {
  return units(characters(tick) * 7);
}

/**
 * Where a bubble meant to be centred on `x` is centred, so that it stays
 * inside the drawing: moved inward by as much as it would stick out.
 */
function centreInside(x: number, width: number): number {
  return Math.min(Math.max(x, width / 2), WIDTH - width / 2);
}

/**
 * Which row each labelled arc's length goes in, by the arc's index, 0 being
 * the row nearest the arcs, and where it's centred: the nearest row where its
 * bubble overlaps no other. Shorter arcs come first, so an arc inside another
 * has its length under the outer arc's. Each bubble is centred above its
 * arc's middle, unless that would take it past the drawing's edge.
 */
function arcLabelRows(
  line: NumberLine,
): Map<number, { row: number; x: number }> {
  const placed: { row: number; left: number; right: number }[] = [];
  const rows = new Map<number, { row: number; x: number }>();
  const labelled = line.arcs
    .map((arc, index) => ({ arc, index }))
    .filter(({ arc }) => arc.label)
    .sort((p, q) => arcLength(p.arc) - arcLength(q.arc));
  for (const { arc, index } of labelled) {
    const width = lengthWidth(unitsText(arcLength(arc)));
    const x = centreInside(
      (xOf(line, arc.from) + xOf(line, arc.to)) / 2,
      width,
    );
    rows.set(index, { row: placeInRow(placed, x, width), x });
  }
  return rows;
}

/**
 * Where each bubble under the line goes, by its point: centred under it,
 * unless that would take it past the drawing's edge, in the nearest row
 * where it overlaps no other, row 0 being the ticks' numbers' row. Points
 * are taken from left to right.
 */
function underRows(
  line: NumberLine,
  ats: readonly number[],
): Map<number, { row: number; x: number; width: number }> {
  const placed: { row: number; left: number; right: number }[] = [];
  const rows = new Map<number, { row: number; x: number; width: number }>();
  for (const at of [...ats].sort((p, q) => p - q)) {
    const width = bubbleWidth(formatInteger(at));
    const x = centreInside(xOf(line, at), width);
    rows.set(at, { row: placeInRow(placed, x, width), x, width });
  }
  return rows;
}

/**
 * Puts a bubble centred on `x` in the nearest row where it overlaps none of
 * the bubbles already placed, with `ARC_LABEL_GAP` between two of them, adds
 * it to them, and says which row.
 */
function placeInRow(
  placed: { row: number; left: number; right: number }[],
  x: number,
  width: number,
): number {
  const half = (width + ARC_LABEL_GAP) / 2;
  const [left, right] = [x - half, x + half];
  let row = 0;
  while (
    placed.some(
      (other) => other.row === row && other.left < right && left < other.right,
    )
  ) {
    row += 1;
  }
  placed.push({ row, left, right });
  return row;
}

/**
 * Where each row of the drawing goes, from the top: the arcs' lengths, then
 * the arcs and the points' bubbles beside their feet, the line, the ticks'
 * numbers under it, and the rows of bubbles under the line that didn't fit
 * in the ticks' numbers' row.
 */
function layoutOf(line: NumberLine): Layout {
  const rows = arcLabelRows(line);
  const rowCount =
    rows.size === 0
      ? 0
      : Math.max(...[...rows.values()].map(({ row }) => row)) + 1;
  const lengths =
    rowCount === 0 ? 0 : 2 * ARC_LABEL_Y + (rowCount - 1) * ARC_LABEL_ROW;
  const rises = line.arcs.map(
    (arc, index) =>
      riseOf(xOf(line, arc.to) - xOf(line, arc.from)) +
      (rows.get(index)?.row ?? 0) * ROW_RISE,
  );
  const highest = Math.max(0, ...rises);
  const lineY = Math.max(
    12,
    line.arcs.length > 0 ? Math.max(lengths, 8) + highest + FEET : 0,
    line.points.some((point) => point.label)
      ? lengths + BUBBLE_RISE + units(POINT_HEIGHT / 2)
      : 0,
  );
  const shown = line.points.filter((point) => point.label).map(({ at }) => at);
  const sides = sidesOf(line, shown);
  const under = underRows(
    line,
    shown.filter((at) => sides.get(at) === "under"),
  );
  const underRowCount = Math.max(
    1,
    ...[...under.values()].map(({ row }) => row + 1),
  );
  const tickLabelY = lineY + 20;
  // Room under the ticks' numbers, or under the lowest row of bubbles there.
  const bottom =
    under.size > 0 ? tickLabelY + units(POINT_HEIGHT / 2) : lineY + 32;
  return {
    height: bottom + (underRowCount - 1) * UNDER_ROW,
    lineY,
    tickLabelY,
    bubbleY: lineY - BUBBLE_RISE,
    arcLabels: new Map(
      [...rows].map(([index, { row, x }]) => [
        index,
        { x, y: ARC_LABEL_Y + (rowCount - 1 - row) * ARC_LABEL_ROW },
      ]),
    ),
    sides,
    under: new Map(
      [...under].map(([at, { row, x, width }]) => [
        at,
        { x, y: tickLabelY + row * UNDER_ROW, row, width },
      ]),
    ),
    rises,
  };
}

function xOf(line: NumberLine, value: number): number {
  return MARGIN + positionOf(line, value) * (WIDTH - 2 * MARGIN);
}

/**
 * Whether the ticks' numbers would touch, as -60 to 60 by 10 would: then
 * they're drawn smaller. A character is about 7 units wide at most.
 */
export function crowded(line: NumberLine): boolean {
  const ticks = ticksOf(line);
  const longest = Math.max(...ticks.map(characters));
  const spacing = (WIDTH - 2 * MARGIN) / (ticks.length - 1);
  return longest * 7 > spacing - 3;
}

export function NumberLineDrawing({ line }: { line: NumberLine }) {
  const layout = layoutOf(line);
  const { height, lineY, tickLabelY } = layout;
  const x = (value: number) => xOf(line, value);
  const tickLabelClass = crowded(line) ? "text-xs" : "font-medium";
  const shown = line.points.filter((point) => point.label);
  /**
   * Ticks whose numbers aren't drawn under the line: under a point that hides
   * it, or where a bubble in the ticks' numbers' row would cover it.
   */
  const unlabelled = new Set([
    ...line.points.filter((point) => !point.label).map(({ at }) => at),
    ...ticksOf(line).filter((tick) =>
      [...layout.under.values()].some(
        (bubble) =>
          bubble.row === 0 &&
          Math.abs(x(tick) - bubble.x) <
            (bubble.width + tickNumberWidth(tick)) / 2,
      ),
    ),
  ]);

  /** Something laid over the SVG, at a place in its units. */
  const place = (
    key: string,
    at: { x: number; y: number },
    className: string,
    content: ReactNode,
  ) => (
    <span
      key={key}
      className={`absolute -translate-y-1/2 leading-none whitespace-nowrap ${className}`}
      // The box runs left to right, so "left" is the line's start.
      style={{
        left: `${round((at.x / WIDTH) * 100)}%`,
        top: `${round((at.y / height) * 100)}%`,
      }}
    >
      {content}
    </span>
  );

  return (
    <div
      dir="ltr"
      role="img"
      aria-label={describeNumberLine(line)}
      className="relative mt-2 w-full max-w-sm text-sm"
    >
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        className="block w-full"
        aria-hidden="true"
      >
        <g
          className={`fill-none ${NAVY.stroke}`}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1={10} y1={lineY} x2={WIDTH - 10} y2={lineY} />
          {/* The line goes on past both ends. */}
          <polyline points={`17,${lineY - 5} 10,${lineY} 17,${lineY + 5}`} />
          <polyline
            points={`${WIDTH - 17},${lineY - 5} ${WIDTH - 10},${lineY} ${WIDTH - 17},${lineY + 5}`}
          />
          {smallMarksOf(line).map((n) => (
            <line
              key={`mark ${n}`}
              x1={x(n)}
              x2={x(n)}
              y1={lineY - SMALL_MARK}
              y2={lineY + SMALL_MARK}
              strokeWidth={1.25}
            />
          ))}
          {ticksOf(line).map((tick) => (
            <line
              key={tick}
              x1={x(tick)}
              x2={x(tick)}
              y1={lineY - TICK}
              y2={lineY + TICK}
            />
          ))}
        </g>
        <Arcs line={line} x={x} lineY={lineY} rises={layout.rises} />
        {dotsOf(line).map((at) => (
          <circle
            key={at}
            className={colourOf(line, at).fill}
            cx={x(at)}
            cy={lineY}
            r={DOT}
          />
        ))}
      </svg>
      {ticksOf(line).map((tick) =>
        unlabelled.has(tick)
          ? null
          : place(
              `tick ${tick}`,
              { x: x(tick), y: tickLabelY },
              `-translate-x-1/2 ${tickLabelClass} ${NAVY.text}`,
              <NumberText value={tick} />,
            ),
      )}
      {shown.map(({ at }) => {
        const side = layout.sides.get(at) ?? "above";
        const above = {
          x:
            side === "above"
              ? centreInside(x(at), bubbleWidth(formatInteger(at)))
              : x(at),
          y: layout.bubbleY,
        };
        return place(
          `point ${at}`,
          layout.under.get(at) ?? above,
          `${SIDE_CLASS[side]} ${BUBBLE} ${colourOf(line, at).bubble}`,
          <NumberText value={at} />,
        );
      })}
      {line.arcs.map((arc, i) => {
        const label = layout.arcLabels.get(i);
        return label
          ? place(
              `arc ${i}`,
              label,
              `-translate-x-1/2 ${LENGTH_BUBBLE} ${arcColour(line, i).bubble}`,
              <Units count={arcLength(arc)} />,
            )
          : null;
      })}
    </div>
  );
}

/** An arc's length in units, as text: "٧ وحدات", "وحدتان". */
function unitsText(count: number): string {
  const form = arabicPluralForm(count);
  const word = ar.practice.numberLine.units[form];
  // Ones and twos are said in words alone.
  return form === "one" || form === "two"
    ? word
    : `${formatInteger(count)} ${word}`;
}

/** An arc's length in units, read right to left: "٧ وحدات", "وحدتان". */
function Units({ count }: { count: number }) {
  const form = arabicPluralForm(count);
  const word = ar.practice.numberLine.units[form];
  // Ones and twos are said in words alone.
  if (form === "one" || form === "two") return <span dir="rtl">{word}</span>;
  return (
    <span dir="rtl">
      <NumberText value={count} /> {word}
    </span>
  );
}

/** The points drawn as dots: the listed ones, and where each move ends. */
function dotsOf(line: NumberLine): number[] {
  return [...new Set([...line.points.map(({ at }) => at), ...moveEnds(line)])];
}

/**
 * How far an arc's foot stands from a number where one arc ends and the next
 * starts, so an arrowhead never lands on the next arc's start (`feetOf`).
 */
const JOINT_GAP = 4;

/**
 * Where the `i`th arc's feet stand, at its start and at its end. Where
 * another arc ends at its start, or starts at its end, the two feet stand
 * apart. When the two go the same way, each foot moves `JOINT_GAP` to its
 * own arc's side of the number. When the second turns back, both arcs are on
 * the same side, so the one that ends keeps its foot on the number, under
 * its arrowhead, and the one that starts moves twice as far along its way.
 * A foot moves at most a quarter of its arc's width, so a short arc still
 * points its way.
 */
function feetOf(
  line: NumberLine,
  x: (value: number) => number,
  i: number,
): [number, number] {
  const arc = line.arcs[i]!;
  const wayOf = (other: typeof arc) => Math.sign(other.to - other.from);
  const way = wayOf(arc);
  const before = line.arcs.find((other, j) => j !== i && other.to === arc.from);
  const after = line.arcs.find((other, j) => j !== i && other.from === arc.to);
  const atStart =
    before === undefined ? 0 : (wayOf(before) === way ? 1 : 2) * JOINT_GAP;
  const atEnd = after !== undefined && wayOf(after) === way ? JOINT_GAP : 0;
  const most = Math.abs(x(arc.to) - x(arc.from)) / 4;
  return [
    x(arc.from) + way * Math.min(atStart, most),
    x(arc.to) - way * Math.min(atEnd, most),
  ];
}

/**
 * The arcs, dashed, each rising from just above its points to its top
 * (`rises`): a cubic curve whose control points are almost straight above
 * its ends, so it leaves and reaches them nearly upright, beside their
 * bubbles. A move has an arrowhead at its end. Where one arc ends and
 * another starts, their feet stand apart (`feetOf`).
 */
function Arcs({
  line,
  x,
  lineY,
  rises,
}: {
  line: NumberLine;
  x: (value: number) => number;
  lineY: number;
  rises: readonly number[];
}) {
  const points = new Set(dotsOf(line));
  /** An arc's end stops above its point, or comes down to a bare tick. */
  const footOf = (value: number) =>
    points.has(value) ? lineY - FEET : lineY - 3;
  return (
    <g
      className="fill-none"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {line.arcs.map((arc, i) => {
        const [x1, x2] = feetOf(line, x, i);
        const [y1, y2] = [footOf(arc.from), footOf(arc.to)];
        const lean = 0.15 * (x2 - x1);
        // A cubic curve rises 3/4 as high as its control points.
        const controlY = lineY - FEET - rises[i]! / 0.75;
        const colour = arcColour(line, i);
        const path = [
          `M${round(x1)} ${y1}`,
          `C${round(x1 + lean)} ${round(controlY)}`,
          `${round(x2 - lean)} ${round(controlY)}`,
          `${round(x2)} ${y2}`,
        ];
        return (
          <g key={i} className={colour.stroke}>
            <path d={path.join(" ")} strokeDasharray="5 4" />
            {arc.arrow && (
              <polyline points={arrowhead(x2, y2, lean, y2 - controlY)} />
            )}
          </g>
        );
      })}
    </g>
  );
}

/**
 * An open arrowhead whose tip is at (x, y), pointing along (dx, dy): the
 * curve's direction where it ends, from its last control point to its end.
 */
function arrowhead(x: number, y: number, dx: number, dy: number): string {
  const length = Math.hypot(dx, dy);
  const [ux, uy] = [dx / length, dy / length];
  const [back, half] = [8, 5];
  const base = { x: x - ux * back, y: y - uy * back };
  const corners = [
    [base.x - uy * half, base.y + ux * half],
    [x, y],
    [base.x + uy * half, base.y - ux * half],
  ];
  return corners
    .map(([cx = 0, cy = 0]) => `${round(cx)},${round(cy)}`)
    .join(" ");
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * What screen readers say for a drawing: its range, then each point and arc,
 * with negatives said "سالب ٤". A point that hides its number is said to have
 * none, so a "which number is marked?" question can't be answered by ear.
 */
export function describeNumberLine(line: NumberLine): string {
  const text = ar.practice.numberLine;
  const separator = ar.common.separator;
  const say = (value: number) =>
    value < 0 ? `${text.minus} ${formatInteger(-value)}` : formatInteger(value);
  const sentences = [
    `${text.line} ${say(line.from)} ${text.to} ${say(line.to)}${
      line.step > 1 ? `${separator}${text.step} ${say(line.step)}` : ""
    }`,
    ...line.points.map((point) =>
      point.label ? `${text.point} ${say(point.at)}` : text.hiddenPoint,
    ),
    ...line.arcs.map(
      (arc) =>
        `${arc.arrow ? text.arrow : text.arc} ${say(arc.from)} ${text.to} ${say(arc.to)}${
          arc.label
            ? `${separator}${text.length} ${unitsText(arcLength(arc))}`
            : ""
        }`,
    ),
  ];
  return sentences.map((sentence) => `${sentence}.`).join(" ");
}
