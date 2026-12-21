import fc from "fast-check";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  fillNumberLine,
  MAX_MARKED_SPAN,
  type NumberLineSpec,
} from "@/domain/number-line";

import {
  BESIDE_GAP,
  bubbleWidth,
  crowded,
  describeNumberLine,
  LENGTH_BUBBLE_HEIGHT,
  lengthWidth,
  NumberLineDrawing,
  POINT_BUBBLE_HEIGHT,
  wholeNumberSpacing,
} from "./number-line";

const lineOf = (spec: NumberLineSpec) => fillNumberLine(spec, {});

const render = (spec: NumberLineSpec) =>
  renderToStaticMarkup(
    createElement(NumberLineDrawing, { line: lineOf(spec) }),
  );

/**
 * Each number laid over the drawing, after the SVG: its text, its place in
 * percent, whether it's in a bubble, and its classes.
 */
function labels(html: string) {
  const overlay = html.slice(
    html.indexOf("</svg>") + "</svg>".length,
    html.lastIndexOf("</div>"),
  );
  return overlay
    .split('<span class="absolute ')
    .slice(1)
    .map((piece) => {
      const [, className = "", left, top, inner = ""] =
        /^([^"]*)" style="left:([\d.]+)%;top:([\d.]+)%">(.*)<\/span>$/.exec(
          piece,
        ) ?? [];
      return {
        // The text between the tags: "<bdi dir="rtl">٨</bdi> وحدات" reads
        // "٨ وحدات".
        text: [...inner.matchAll(/(?:^|>)([^<]+)/g)]
          .map(([, part]) => part)
          .join(""),
        left: Number(left),
        top: Number(top),
        bubble: className.includes("rounded-lg"),
        className,
      };
    });
}

const ticksOnly = (shown: ReturnType<typeof labels>) =>
  shown.filter((label) => !label.bubble);
const bubbles = (shown: ReturnType<typeof labels>) =>
  shown.filter((label) => label.bubble);

/** The drawing's height, in the SVG's units. */
const heightOf = (html: string) =>
  Number(/viewBox="0 0 320 ([\d.]+)"/.exec(html)?.[1]);

/** A length's bubble, in its smaller text. */
const isLength = (label: { className: string }) =>
  label.className.includes("text-[11px]");

/**
 * Each arc as drawn, in the drawing's order: its colour, where its feet
 * stand, and how high its control points are (smaller is higher).
 */
function arcsOf(html: string) {
  return [
    ...html.matchAll(/<g class="stroke-([a-z]+)-[^"]*"><path d="([^"]+)"/g),
  ].map(([, colour, d = ""]) => {
    // "M58 y1 Cx y x y x2 y2"
    const parts = d.replace(/[MC]/g, "").split(" ").map(Number);
    return { colour, from: parts[0], to: parts[6], controlY: parts[3] ?? 0 };
  });
}

/** Each dot, from left to right: its colour and where it is. */
function dotsOf(html: string) {
  return [
    ...html.matchAll(/<circle class="fill-([a-z]+)-[^"]*" cx="([\d.]+)"/g),
  ]
    .map(([, colour, cx]) => ({ colour, x: Number(cx) }))
    .sort((p, q) => p.x - q.x);
}

describe("NumberLineDrawing", () => {
  it("runs left to right, as a picture described for screen readers", () => {
    const html = render({ from: -2, to: 2, points: [{ at: 1 }] });
    expect(html).toMatch(
      /^<div dir="ltr" role="img" aria-label="خط الأعداد من سالب ٢ إلى ٢\. نقطة عند ١\." class="[^"]*">/,
    );
    expect(html).toContain('<svg viewBox="0 0 320 ');
    expect(html).toContain('aria-hidden="true"');
  });

  it("shows every tick's number through the number display, left to right", () => {
    const shown = labels(render({ from: -3, to: 3 }));
    // NumberText writes a negative's minus first, and its bdi draws it on
    // the right of the digits.
    expect(shown.map((label) => label.text)).toEqual([
      "-٣",
      "-٢",
      "-١",
      "٠",
      "١",
      "٢",
      "٣",
    ]);
    const lefts = shown.map((label) => label.left);
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
    expect(new Set(shown.map((label) => label.top)).size).toBe(1);
  });

  it("puts the line's ends and zero where the steps say", () => {
    const [first, , middle, , last] = labels(
      render({ from: -20, to: 20, step: 10 }),
    );
    expect(first?.left).toBe(7.5);
    expect(middle?.left).toBe(50);
    expect(last?.left).toBe(92.5);
  });

  it("draws small marks between the ticks, without numbers", () => {
    const html = render({ from: -4, to: 4, step: 2 });
    // 1 line, 5 ticks and 4 small marks, but only the ticks' 5 numbers.
    expect(html.match(/<line /g)).toHaveLength(10);
    expect(labels(html)).toHaveLength(5);
  });

  it("keeps small marks at least 6 units apart, about 6 px on a phone", () => {
    expect(wholeNumberSpacing(MAX_MARKED_SPAN)).toBeGreaterThanOrEqual(6);
    expect(wholeNumberSpacing(MAX_MARKED_SPAN + 1)).toBeLessThan(6);
  });

  it("draws a crowded line's numbers smaller, so they don't touch", () => {
    expect(crowded(lineOf({ from: -60, to: 60, step: 10 }))).toBe(true);
    expect(crowded(lineOf({ from: -12, to: 12, step: 2 }))).toBe(true);
    expect(crowded(lineOf({ from: -10, to: 10, step: 2 }))).toBe(false);
    expect(crowded(lineOf({ from: 0, to: 12 }))).toBe(false);
    const [first] = labels(render({ from: -60, to: 60, step: 10 }));
    expect(first?.className).toContain("text-xs");
  });

  it("hides the number under a point that hides it, and shows a shown point's number in a bubble above it", () => {
    const shown = labels(
      render({
        from: -2,
        to: 2,
        points: [{ at: -1, label: false }, { at: 2 }],
      }),
    );
    expect(ticksOnly(shown).map((label) => label.text)).toEqual([
      "-٢",
      "٠",
      "١",
      "٢",
    ]);
    const [bubble, ...others] = bubbles(shown);
    expect(others).toEqual([]);
    expect(bubble).toMatchObject({ text: "٢", left: 92.5 });
    expect(bubble?.top).toBeLessThan(shown[0]?.top ?? 0);
  });

  it("shows a point between two ticks in its bubble only", () => {
    const shown = labels(
      render({ from: -20, to: 20, step: 10, points: [{ at: -7 }] }),
    );
    expect(ticksOnly(shown)).toHaveLength(5);
    expect(bubbles(shown).map((label) => label.text)).toEqual(["-٧"]);
  });

  it("makes room above the line only for what it draws there", () => {
    expect(heightOf(render({ from: -2, to: 2 }))).toBe(44);
    expect(
      heightOf(render({ from: -2, to: 2, points: [{ at: 1, label: false }] })),
    ).toBe(44);
    expect(heightOf(render({ from: -2, to: 2, points: [{ at: 1 }] }))).toBe(71);
    expect(
      heightOf(render({ from: -2, to: 2, arcs: [{ from: 0, to: 2 }] })),
    ).toBe(103);
    expect(
      heightOf(
        render({ from: -2, to: 2, arcs: [{ from: 0, to: 2, label: false }] }),
      ),
    ).toBe(79);
  });

  it("shows an arc's length in units above its middle, unless it hides it", () => {
    const shown = labels(
      render({
        from: -4,
        to: 4,
        arcs: [
          { from: 0, to: 4 },
          { from: -4, to: 0, label: false },
        ],
      }),
    );
    expect(bubbles(shown)).toEqual([
      expect.objectContaining({
        text: "٤ وحدات",
        left: 71.25,
        // Smaller than a point's number.
        className: expect.stringContaining("text-[11px]"),
      }),
    ]);
  });

  it("puts lengths whose bubbles would overlap in rows, each above its own arc", () => {
    // The distances from 0 to 2 and to -2: their middles are 27 units apart,
    // less than a bubble's width.
    const opposites: NumberLineSpec = {
      from: -10,
      to: 10,
      step: 2,
      arcs: [
        { from: 0, to: 2 },
        { from: 0, to: -2 },
      ],
    };
    const html = render(opposites);
    const [right, left] = bubbles(labels(html));
    expect(right).toMatchObject({ text: "وحدتان", left: 54.25 });
    expect(left).toMatchObject({ text: "وحدتان", left: 45.75 });
    expect(right?.top).not.toBe(left?.top);
    // The drawing grows by the second row, and by the second arc rising with
    // it.
    const one = render({ ...opposites, arcs: [{ from: 0, to: 2 }] });
    expect(heightOf(html)).toBe(heightOf(one) + 32 + 16);
  });

  it("puts an inner arc's length under the outer arc's", () => {
    const shown = bubbles(
      labels(
        render({
          from: 0,
          to: 4,
          arcs: [
            { from: 0, to: 4 },
            { from: 1, to: 3 },
          ],
        }),
      ),
    );
    const outer = shown.find((label) => label.text === "٤ وحدات");
    const inner = shown.find((label) => label.text === "وحدتان");
    expect(outer?.left).toBe(50);
    expect(inner?.left).toBe(50);
    expect(inner?.top).toBeGreaterThan(outer?.top ?? Infinity);
  });

  it("keeps lengths in one row when their bubbles don't touch", () => {
    const html = render({
      from: 0,
      to: 10,
      arcs: [
        { from: 0, to: 3 },
        { from: 3, to: 8 },
      ],
    });
    const [first, second] = bubbles(labels(html));
    expect(first?.top).toBe(second?.top);
    expect(heightOf(html)).toBe(
      heightOf(render({ from: 0, to: 10, arcs: [{ from: 3, to: 8 }] })),
    );
  });

  it("counts an arc's length as Arabic counts", () => {
    const length = (to: number) =>
      bubbles(labels(render({ from: 0, to: 12, arcs: [{ from: 0, to }] })))[0]
        ?.text;
    expect(length(1)).toBe("وحدة واحدة");
    expect(length(2)).toBe("وحدتان");
    expect(length(10)).toBe("١٠ وحدات");
    expect(length(11)).toBe("١١ وحدةً");
  });

  it("puts a point's bubble beside its arcs, on the other side, or under the line when they leave both ways", () => {
    const shown = labels(
      render({
        from: -2,
        to: 10,
        points: [{ at: 0 }, { at: 3 }, { at: 8 }],
        arcs: [
          { from: 0, to: 3, arrow: true, label: false },
          { from: 3, to: 8, arrow: true, label: false },
        ],
      }),
    );
    const bubbleOf = (text: string) =>
      bubbles(shown).find((label) => label.text === text);
    // 0's arc leaves to the right, so its bubble is on the left; 8's arc
    // comes from the left, so its bubble is on the right.
    expect(bubbleOf("٠")?.className).toContain("-100%");
    expect(bubbleOf("٨")?.className).toContain("translate-x-1.5");
    // 3 has an arc on each side: its bubble takes its tick's number's place.
    const tickTop = ticksOnly(shown)[0]?.top;
    expect(bubbleOf("٣")?.top).toBe(tickTop);
    expect(ticksOnly(shown).map((label) => label.text)).not.toContain("٣");
  });

  it("puts a point's bubble under the line when it wouldn't fit beside its arcs, on either end tick", () => {
    const shown = labels(
      render({
        from: -2,
        to: 2,
        points: [{ at: -2 }, { at: 2 }],
        arcs: [
          { from: 0, to: -2, label: false },
          { from: 0, to: 2, label: false },
        ],
      }),
    );
    const tickTop = ticksOnly(shown)[0]?.top;
    expect(bubbles(shown)).toEqual([
      expect.objectContaining({ text: "-٢", left: 7.5, top: tickTop }),
      expect.objectContaining({ text: "٢", left: 92.5, top: tickTop }),
    ]);
    expect(ticksOnly(shown).map((label) => label.text)).toEqual([
      "-١",
      "٠",
      "١",
    ]);
  });

  it("puts a long number's bubble under the line one tick in, and hides the ticks' numbers it would cover", () => {
    const shown = labels(
      render({
        from: -120,
        to: 120,
        step: 20,
        points: [{ at: -100 }],
        arcs: [{ from: -100, to: 0, label: false }],
      }),
    );
    expect(bubbles(shown)).toEqual([
      expect.objectContaining({
        text: "-١٠٠",
        top: ticksOnly(shown)[0]?.top,
      }),
    ]);
    const ticks = ticksOnly(shown).map((label) => label.text);
    expect(ticks).not.toContain("-١٢٠");
    expect(ticks).not.toContain("-٨٠");
    expect(ticks).toContain("-٦٠");
  });

  it("puts every bubble beside its arcs under the line when one of them must go there, so opposites look alike", () => {
    // -50's minus makes its bubble too wide to fit on its left; 50's would
    // fit on its right, but goes under the line too.
    const shown = labels(
      render({
        from: -60,
        to: 60,
        step: 10,
        points: [{ at: -50 }, { at: 50 }],
        arcs: [{ from: -50, to: 50 }],
      }),
    );
    const tickTop = ticksOnly(shown)[0]?.top;
    const points = bubbles(shown).filter((label) => !label.text.includes(" "));
    expect(points.map((label) => [label.text, label.top])).toEqual([
      ["-٥٠", tickTop],
      ["٥٠", tickTop],
    ]);
  });

  it("puts bubbles under the line that would overlap in rows, and grows the drawing by each row", () => {
    // 0's bubble doesn't fit on its left, so 0's and 1's both go under the
    // line, where they're too close for one row.
    const close: NumberLineSpec = {
      from: 0,
      to: 24,
      step: 2,
      points: [{ at: 0 }, { at: 1 }],
      arcs: [{ from: 0, to: 1, label: false }],
    };
    const html = render(close);
    const shown = labels(html);
    const tickTop = ticksOnly(shown)[0]?.top ?? 0;
    const [zero, one] = bubbles(shown);
    expect(zero).toMatchObject({ text: "٠", top: tickTop });
    expect(one?.text).toBe("١");
    expect(one?.top).toBeGreaterThan(tickTop);
    // The second row doesn't hide the tick's number above it.
    expect(ticksOnly(shown).map((label) => label.text)).toContain("٢");
    expect(heightOf(html)).toBe(
      heightOf(render({ ...close, points: [{ at: 0 }] })) + 36,
    );
  });

  it("hides the tick's number next to a point between ticks whose bubble goes under the line", () => {
    const shown = labels(
      render({
        from: -10,
        to: 10,
        step: 5,
        points: [{ at: -9 }],
        arcs: [{ from: -9, to: 0, label: false }],
      }),
    );
    expect(bubbles(shown)[0]?.top).toBe(ticksOnly(shown)[0]?.top);
    expect(ticksOnly(shown).map((label) => label.text)).toEqual([
      "-٥",
      "٠",
      "٥",
      "١٠",
    ]);
  });

  it("moves a bubble above a point or an arc inward when it would leave the drawing", () => {
    const [point] = bubbles(
      labels(render({ from: 0, to: 1000, step: 100, points: [{ at: 1000 }] })),
    );
    // 1000 is at 92.5%, but its bubble is too wide to be centred there.
    expect(point?.left).toBeLessThan(92.5);
    const [length] = bubbles(
      labels(render({ from: 0, to: 12, arcs: [{ from: 0, to: 1 }] })),
    );
    // The arc's middle is at 11%.
    expect(length?.left).toBeGreaterThan(11);
  });

  it("keeps every bubble inside the drawing, bubbles under the line apart, and every length clear of the other bubbles, at the drawing's smallest", () => {
    const lines = fc
      .record({
        step: fc.constantFrom(1, 2, 5, 10, 20, 100, 1000),
        first: fc.integer({ min: -12, max: 0 }),
        ticks: fc.integer({ min: 2, max: 13 }),
      })
      .chain(({ step, first, ticks }) => {
        const from = first * step;
        const to = from + (ticks - 1) * step;
        const number = fc.integer({ min: from, max: to });
        return fc.record({
          from: fc.constant(from),
          to: fc.constant(to),
          step: fc.constant(step),
          points: fc
            .uniqueArray(number, { maxLength: 4 })
            .map((ats) => ats.map((at) => ({ at }))),
          arcs: fc.array(
            fc
              .tuple(number, number, fc.boolean())
              .filter(([start, end]) => start !== end)
              .map(([start, end, arrow]) => ({ from: start, to: end, arrow })),
            { maxLength: 3 },
          ),
        });
      });
    fc.assert(
      fc.property(lines, (spec) => {
        const html = render(spec);
        const shown = labels(html);
        const tickTop = ticksOnly(shown)[0]?.top ?? 0;
        const height = heightOf(html);
        const placed = bubbles(shown).map((bubble) => {
          const x = (bubble.left / 100) * 320;
          const width = isLength(bubble)
            ? lengthWidth(bubble.text)
            : bubbleWidth(bubble.text);
          const [start, end] = bubble.className.includes("-100%")
            ? [x - BESIDE_GAP - width, x - BESIDE_GAP]
            : bubble.className.includes("translate-x-1.5")
              ? [x + BESIDE_GAP, x + BESIDE_GAP + width]
              : [x - width / 2, x + width / 2];
          // Places are rounded to a hundredth of a percent.
          expect(start).toBeGreaterThanOrEqual(-0.05);
          expect(end).toBeLessThanOrEqual(320.05);
          // Up and down, at the drawing's smallest, where bubbles are
          // tallest in its units.
          const middle = (bubble.top / 100) * height;
          const half =
            (isLength(bubble) ? LENGTH_BUBBLE_HEIGHT : POINT_BUBBLE_HEIGHT) / 2;
          return {
            top: bubble.top,
            length: isLength(bubble),
            start,
            end,
            upper: middle - half,
            lower: middle + half,
          };
        });
        const apart = (
          p: (typeof placed)[number],
          q: (typeof placed)[number],
        ) =>
          q.end <= p.start ||
          p.end <= q.start ||
          // Places are rounded to a hundredth of a percent.
          q.lower <= p.upper + 0.1 ||
          p.lower <= q.upper + 0.1;
        for (const [i, bubble] of placed.entries()) {
          for (const other of placed.slice(i + 1)) {
            const under = bubble.top >= tickTop && other.top >= tickTop;
            if (under || bubble.length || other.length) {
              expect(apart(bubble, other)).toBe(true);
            }
          }
        }
      }),
    );
  });

  it("draws arcs dashed, a move with an arrowhead, in purple with the point it ends at", () => {
    const html = render({
      from: 0,
      to: 4,
      points: [{ at: 2 }, { at: 4 }],
      arcs: [
        { from: 0, to: 2, arrow: true },
        { from: 2, to: 4 },
      ],
    });
    expect(html.match(/<path /g)).toHaveLength(2);
    expect(html.match(/stroke-dasharray="5 4"/g)).toHaveLength(2);
    // The line's two ends, and the move's head.
    expect(html.match(/<polyline /g)).toHaveLength(3);
    expect(html).toMatch(/<g class="stroke-purple-600[^"]*"><path [^>]*>/);
    expect(html).toMatch(
      /<g class="stroke-blue-500[^"]*"><path [^>]*><\/path><\/g>/,
    );
    expect(html.match(/<circle class="fill-purple-600/g)).toHaveLength(1);
    expect(html.match(/<circle class="fill-blue-500/g)).toHaveLength(1);
  });

  it("gives a drawing's moves purple and orange in turn, each with the point it ends at and its length", () => {
    const html = render({
      from: -4,
      to: 4,
      points: [{ at: -3 }],
      arcs: [
        { from: -3, to: 0, arrow: true },
        { from: 0, to: 1, arrow: true },
        // Not a move: blue, and it doesn't take a turn.
        { from: -4, to: -3, label: false },
        { from: 1, to: 3, arrow: true },
      ],
    });
    expect(arcsOf(html).map(({ colour }) => colour)).toEqual([
      "purple",
      "orange",
      "blue",
      "purple",
    ]);
    expect(dotsOf(html).map(({ colour }) => colour)).toEqual([
      "blue",
      "purple",
      "orange",
      "purple",
    ]);
    const lengths = bubbles(labels(html)).filter(isLength);
    expect(
      lengths.map(({ text, className }) => [
        text,
        /bg-[a-z]+/.exec(className)?.[0],
      ]),
    ).toEqual([
      ["٣ وحدات", "bg-fuchsia"],
      ["وحدة واحدة", "bg-orange"],
      ["وحدتان", "bg-fuchsia"],
    ]);
    // A point's number keeps the text's size.
    expect(bubbles(labels(html)).filter((label) => !isLength(label))).toEqual([
      expect.objectContaining({ text: "-٣" }),
    ]);
  });

  it("ends every move on a dot, listed as a point or not, and keeps its tick's number", () => {
    const html = render({
      from: -4,
      to: 4,
      arcs: [
        { from: -3, to: 0, arrow: true, label: false },
        { from: 0, to: 1, arrow: true, label: false },
        { from: 2, to: 4, label: false },
      ],
    });
    // 0 and 1, at 160 and 194; nothing where a move starts or a plain arc
    // ends.
    expect(dotsOf(html)).toEqual([
      { colour: "purple", x: 160 },
      { colour: "orange", x: 194 },
    ]);
    expect(ticksOnly(labels(html)).map((label) => label.text)).toEqual([
      "-٤",
      "-٣",
      "-٢",
      "-١",
      "٠",
      "١",
      "٢",
      "٣",
      "٤",
    ]);
    expect(html).not.toContain("نقطة");
  });

  it("starts an arc away from a number where another ends, so an arrowhead never lands on the next arc", () => {
    // On -4 to 4, -3 is at 58, -1 at 126, 0 at 160, 1 at 194 and 2 at 228.
    const feet = (spec: NumberLineSpec) =>
      arcsOf(render(spec)).map(({ from, to }) => [from, to]);
    // Rightwards: the first arc ends on 0, the next starts 8 past it.
    expect(
      feet({
        from: -4,
        to: 4,
        arcs: [
          { from: -3, to: 0, arrow: true },
          { from: 0, to: 1, arrow: true },
        ],
      }),
    ).toEqual([
      [58, 160],
      [168, 194],
    ]);
    // Leftwards, the same on the other side.
    expect(
      feet({
        from: -4,
        to: 4,
        arcs: [
          { from: 2, to: -1, arrow: true },
          { from: -1, to: -3, arrow: true },
        ],
      }),
    ).toEqual([
      [228, 126],
      [118, 58],
    ]);
    // Two arcs that only leave a number both start there.
    expect(
      feet({
        from: -4,
        to: 4,
        arcs: [
          { from: 0, to: 2 },
          { from: 0, to: -2 },
        ],
      }),
    ).toEqual([
      [160, 228],
      [160, 92],
    ]);
    // A move that turns back starts 8 short of 0, on its own way.
    expect(
      feet({
        from: -4,
        to: 4,
        arcs: [
          { from: -3, to: 0, arrow: true },
          { from: 0, to: -1, arrow: true },
        ],
      }),
    ).toEqual([
      [58, 160],
      [152, 126],
    ]);
    // On 0 to 100 by tens, 0, 1 and 2 are 2.72 apart: the second arc starts a
    // quarter of that past 1, so it still points right.
    expect(
      feet({
        from: 0,
        to: 100,
        step: 10,
        arcs: [
          { from: 0, to: 1, arrow: true },
          { from: 1, to: 2, arrow: true },
        ],
      }),
    ).toEqual([
      [24, 26.72],
      [27.4, 29.44],
    ]);
    // One arc ends at 0 and two leave it, one each way, the one to 1 short:
    // on -34 to 34 by 17, each number is 4 apart and 0 is at 160. The two
    // start on either side of the arrowhead, the short one a quarter of its
    // width away.
    expect(
      feet({
        from: -34,
        to: 34,
        step: 17,
        arcs: [
          { from: 0, to: 1, arrow: true },
          { from: -8, to: 0, arrow: true },
          { from: 0, to: -4, arrow: true },
        ],
      }),
    ).toEqual([
      [161, 164],
      [128, 160],
      [156, 144],
    ]);
  });

  it("raises an arc with its length's row, so the higher bubble is over the higher arc", () => {
    const html = render({
      from: -10,
      to: 10,
      step: 2,
      arcs: [
        { from: 0, to: 2 },
        { from: 0, to: -2 },
      ],
    });
    const [lower, higher] = arcsOf(html);
    const [lowerLength, higherLength] = bubbles(labels(html));
    expect(higherLength?.top).toBeLessThan(lowerLength?.top ?? 0);
    // 16 units higher: a cubic curve rises 3/4 as high as its control points.
    expect((lower?.controlY ?? 0) - (higher?.controlY ?? 0)).toBeCloseTo(
      (16 * 4) / 3,
      1,
    );
  });

  it("raises an arc whose length is in a higher row above every arc whose length is lower, however wide", () => {
    // The two short arcs' lengths overlap, so 9 to 10's goes a row up, while
    // the long arc's, clear of 2 to 3's, stays in the nearest row.
    const html = render({
      from: 0,
      to: 20,
      step: 2,
      arcs: [
        { from: 2, to: 3 },
        { from: 9, to: 10 },
        { from: 0, to: 20 },
      ],
    });
    const [first, raised, long] = arcsOf(html);
    const [firstLength, raisedLength, longLength] = bubbles(labels(html));
    expect(raisedLength?.top).toBeLessThan(firstLength?.top ?? 0);
    expect(raisedLength?.top).toBeLessThan(longLength?.top ?? 0);
    expect(raised?.controlY).toBeLessThan(first?.controlY ?? 0);
    expect(raised?.controlY).toBeLessThan(long?.controlY ?? 0);
  });

  it("gives a number where two moves end the last move's colour, each arrowhead keeping its own", () => {
    const html = render({
      from: -4,
      to: 4,
      arcs: [
        { from: 2, to: 0, arrow: true },
        { from: -2, to: 0, arrow: true },
      ],
    });
    expect(arcsOf(html).map(({ colour }) => colour)).toEqual([
      "purple",
      "orange",
    ]);
    expect(dotsOf(html)).toEqual([{ colour: "orange", x: 160 }]);
  });
});

describe("describeNumberLine", () => {
  it("says the range, each point and each arc, with negatives said in words", () => {
    expect(
      describeNumberLine(
        lineOf({
          from: -6,
          to: 6,
          points: [{ at: 4 }, { at: -5, label: false }],
          arcs: [
            { from: 0, to: 2 },
            { from: -1, to: -4, arrow: true, label: false },
          ],
        }),
      ),
    ).toBe(
      "خط الأعداد من سالب ٦ إلى ٦. نقطة عند ٤. نقطة دون رقم. قوس من ٠ إلى ٢، طوله وحدتان. سهم من سالب ١ إلى سالب ٤.",
    );
  });

  it("says an arc's length in units, as Arabic counts", () => {
    expect(
      describeNumberLine(
        lineOf({ from: -6, to: 6, arcs: [{ from: 4, to: -3 }] }),
      ),
    ).toBe("خط الأعداد من سالب ٦ إلى ٦. قوس من ٤ إلى سالب ٣، طوله ٧ وحدات.");
  });

  it("says the step when the ticks aren't 1 apart", () => {
    expect(describeNumberLine(lineOf({ from: -60, to: 60, step: 10 }))).toBe(
      "خط الأعداد من سالب ٦٠ إلى ٦٠، بين كل علامتين ١٠.",
    );
  });
});
