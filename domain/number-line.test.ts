import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  arcLength,
  fillNumberLine,
  hiddenPoints,
  MAX_TICKS,
  namesInNumberLine,
  type NumberLine,
  numberLineSpecSchema,
  MAX_MARKED_SPAN,
  onTick,
  positionOf,
  revealedNumbers,
  smallMarksOf,
  ticksOf,
} from "./number-line";

const values = { a: 4, b: -3, zero: 0, half: 1.5 };

describe("fillNumberLine", () => {
  it("fills names and keeps whole numbers, with the defaults", () => {
    expect(
      fillNumberLine(
        {
          from: -6,
          to: "a",
          points: [{ at: "b" }, { at: 0, label: false }],
          arcs: [{ from: "zero", to: "b" }],
        },
        values,
      ),
    ).toEqual({
      from: -6,
      to: 4,
      step: 1,
      points: [
        { at: -3, label: true },
        { at: 0, label: false },
      ],
      arcs: [{ from: 0, to: -3, label: true, arrow: false }],
    });
  });

  it("takes a step, and keeps an arc's own choices", () => {
    expect(
      fillNumberLine(
        {
          from: -60,
          to: 60,
          step: 10,
          arcs: [{ from: 10, to: "b", label: false, arrow: true }],
        },
        values,
      ),
    ).toMatchObject({
      step: 10,
      arcs: [{ from: 10, to: -3, label: false, arrow: true }],
    });
  });

  it("reads -0 as 0", () => {
    const line = fillNumberLine({ from: -0, to: 3, points: [{ at: -0 }] }, {});
    expect(Object.is(line.from, 0)).toBe(true);
    expect(Object.is(line.points[0]?.at, 0)).toBe(true);
  });

  it("lets a point that shows its number sit between two ticks", () => {
    expect(
      fillNumberLine(
        { from: -12, to: 12, step: 4, points: [{ at: "b" }] },
        values,
      ).points,
    ).toEqual([{ at: -3, label: true }]);
  });

  it.each([
    [
      "a name the item doesn't have",
      { from: "z", to: 6 },
      'the number line\'s start, "z", names no number of this item',
    ],
    [
      "a name every object has",
      { from: 0, to: "toString" },
      'the number line\'s end, "toString", names no number of this item',
    ],
    [
      "a number that isn't whole",
      { from: 0, to: "half" },
      'the number line\'s end, "half", is 1.5, not a whole number',
    ],
    [
      "a written number that isn't whole",
      { from: 0.5, to: 6 },
      "the number line's start is 0.5, not a whole number",
    ],
    [
      "a step of 0",
      { from: 0, to: 6, step: 0 },
      "the number line's step is 0: it must be 1 or more",
    ],
    [
      "a negative step",
      { from: 0, to: 6, step: "b" },
      "the number line's step is -3: it must be 1 or more",
    ],
    [
      "a line that runs backwards",
      { from: 6, to: -6 },
      "the number line runs from 6 to -6: it must run from the smaller number to the larger",
    ],
    [
      "a line of no length",
      { from: "a", to: 4 },
      "the number line runs from 4 to 4: it must run from the smaller number to the larger",
    ],
    [
      "a line longer than the safe whole numbers",
      {
        from: -Number.MAX_SAFE_INTEGER,
        to: Number.MAX_SAFE_INTEGER,
        step: Number.MAX_SAFE_INTEGER,
      },
      `the number line from -${Number.MAX_SAFE_INTEGER} to ${Number.MAX_SAFE_INTEGER} is too long to draw`,
    ],
    [
      "a line that isn't a whole number of steps",
      { from: 0, to: 10, step: 3 },
      "the number line from 0 to 10 isn't a whole number of steps of 3",
    ],
    [
      "too many ticks",
      { from: -7, to: 7 },
      `the number line from -7 to 7 by 1 has 15 ticks: at most ${MAX_TICKS}, so use a bigger step`,
    ],
    [
      "a point outside the line",
      { from: 0, to: 6, points: [{ at: "b" }] },
      "the number line's point is -3, outside 0 to 6",
    ],
    [
      "a point that hides its number where there's no tick or small mark",
      { from: -60, to: 60, step: 10, points: [{ at: "b", label: false }] },
      "the number line's point at -3 hides its number, so it must sit on a tick or a small mark",
    ],
    [
      "two points in one place",
      { from: -6, to: 6, points: [{ at: "b" }, { at: -3, label: false }] },
      "the number line has two points at -3",
    ],
    [
      "an arc's end outside the line",
      { from: 0, to: 6, arcs: [{ from: 0, to: 7 }] },
      "the number line's arc's end is 7, outside 0 to 6",
    ],
    [
      "an arc of no length",
      { from: 0, to: 6, arcs: [{ from: "a", to: 4 }] },
      "the number line's arc goes from 4 to itself: an arc joins two numbers",
    ],
  ])("refuses %s", (_, spec, message) => {
    expect(() => fillNumberLine(spec, values)).toThrow(message);
  });

  it(`allows ${MAX_TICKS} ticks`, () => {
    expect(ticksOf(fillNumberLine({ from: -6, to: 6 }, {}))).toHaveLength(
      MAX_TICKS,
    );
    expect(
      ticksOf(fillNumberLine({ from: -60, to: 60, step: 10 }, {})),
    ).toHaveLength(MAX_TICKS);
  });
});

/** Any line that can be drawn, with a number on it. */
const drawable = fc
  .record({
    from: fc.integer({ min: -1000, max: 1000 }),
    step: fc.integer({ min: 1, max: 100 }),
    steps: fc.integer({ min: 1, max: MAX_TICKS - 1 }),
  })
  .chain(({ from, step, steps }) =>
    fc.record({
      line: fc.constant(
        fillNumberLine({ from, to: from + step * steps, step }, {}),
      ),
      value: fc.integer({ min: from, max: from + step * steps }),
    }),
  );

describe("ticks and positions", () => {
  const line = fillNumberLine({ from: -12, to: 12, step: 4 }, {});

  it("lists the ticks from left to right", () => {
    expect(ticksOf(line)).toEqual([-12, -8, -4, 0, 4, 8, 12]);
  });

  it("marks the whole numbers between the ticks, when the line is short enough", () => {
    expect(smallMarksOf(line)).toEqual([
      -11, -10, -9, -7, -6, -5, -3, -2, -1, 1, 2, 3, 5, 6, 7, 9, 10, 11,
    ]);
    const marks = (from: number, to: number, step: number) =>
      smallMarksOf(fillNumberLine({ from, to, step }, {}));
    expect(marks(-4, 4, 2)).toEqual([-3, -1, 1, 3]);
    expect(marks(-20, 25, 5)).toHaveLength(MAX_MARKED_SPAN + 1 - 10);
    // Longer, they'd blur together: none.
    expect(marks(-25, 25, 5)).toEqual([]);
    expect(marks(-60, 60, 10)).toEqual([]);
    // Every number has a tick.
    expect(marks(-3, 3, 1)).toEqual([]);
  });

  it("lets a point that hides its number sit on a small mark", () => {
    expect(
      fillNumberLine(
        { from: -12, to: 12, step: 4, points: [{ at: "b", label: false }] },
        values,
      ).points,
    ).toEqual([{ at: -3, label: false }]);
  });

  it("says which numbers have a tick", () => {
    expect([-12, -8, 0, 12].every((n) => onTick(line, n))).toBe(true);
    expect([-11, -3, 1, 10].some((n) => onTick(line, n))).toBe(false);
  });

  it("places numbers from 0 at the start to 1 at the end", () => {
    expect(positionOf(line, -12)).toBe(0);
    expect(positionOf(line, 0)).toBe(0.5);
    expect(positionOf(line, 12)).toBe(1);
    expect(positionOf(line, -3)).toBe(0.375);
  });

  it("places every number of any line in order, between its ends", () => {
    fc.assert(
      fc.property(drawable, ({ line, value }) => {
        const ticks = ticksOf(line);
        expect(ticks[0]).toBe(line.from);
        expect(ticks.at(-1)).toBe(line.to);
        expect(ticks.length).toBeLessThanOrEqual(MAX_TICKS);
        expect(ticks.every((tick) => onTick(line, tick))).toBe(true);
        const at = positionOf(line, value);
        expect(at).toBeGreaterThanOrEqual(0);
        expect(at).toBeLessThanOrEqual(1);
        if (value < line.to)
          expect(positionOf(line, value + 1)).toBeGreaterThan(at);
      }),
    );
  });
});

describe("what a drawing shows", () => {
  const line: NumberLine = {
    from: -6,
    to: 6,
    step: 1,
    points: [
      { at: 4, label: true },
      { at: -5, label: false },
    ],
    arcs: [
      { from: 0, to: 2, label: true, arrow: false },
      { from: -1, to: -4, label: false, arrow: true },
    ],
  };

  it("reveals the shown points, every arc's ends, and the lengths it shows", () => {
    expect([...revealedNumbers(line)].sort((a, b) => a - b)).toEqual([
      -4, -1, 0, 2, 4,
    ]);
  });

  it("marks the points that hide their numbers", () => {
    expect([...hiddenPoints(line)]).toEqual([-5]);
  });

  it("measures an arc either way", () => {
    expect(line.arcs.map(arcLength)).toEqual([2, 3]);
  });
});

describe("namesInNumberLine", () => {
  it("lists the names a drawing uses, once each", () => {
    expect([
      ...namesInNumberLine({
        from: "low",
        to: 6,
        step: "step",
        points: [{ at: "a" }, { at: 3 }],
        arcs: [{ from: "a", to: "answer" }],
      }),
    ]).toEqual(["low", "step", "a", "answer"]);
  });
});

describe("numberLineSpecSchema", () => {
  const issues = (spec: unknown) => {
    const parsed = numberLineSpecSchema.safeParse(spec);
    return parsed.success ? [] : parsed.error.issues.map((i) => i.message);
  };

  it("accepts names and whole numbers", () => {
    expect(
      issues({
        from: "a",
        to: 6,
        step: 2,
        points: [{ at: "b", label: false }],
        arcs: [{ from: 0, to: "b", label: true, arrow: true }],
      }),
    ).toEqual([]);
  });

  it.each([
    ["a name that isn't one", { from: "2a", to: 6 }],
    ["a number that isn't whole", { from: 0.5, to: 6 }],
    ["a missing end", { from: 0 }],
    ["a field it doesn't know", { from: 0, to: 6, ticks: 3 }],
    ["a point's field it doesn't know", { from: 0, to: 6, points: [{ x: 1 }] }],
  ])("refuses %s", (_, spec) => {
    expect(issues(spec)).not.toEqual([]);
  });
});
