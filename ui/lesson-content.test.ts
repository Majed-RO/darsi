import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Block, Line } from "@/domain/content";

import { LessonBlocks, LessonLine } from "./lesson-content";

const blocks = (value: Block[]) =>
  renderToStaticMarkup(createElement(LessonBlocks, { blocks: value }));

const line = (value: Line) =>
  renderToStaticMarkup(createElement(LessonLine, { line: value }));

const FIVE = '<bdi dir="rtl"><bdi dir="rtl">٥</bdi></bdi>';
const five: Line[number] = {
  type: "math",
  tokens: [{ type: "number", value: 5 }],
};

describe("LessonLine", () => {
  it("shows text as it is, and math through the expression display", () => {
    expect(line([{ type: "text", text: "الناتج " }, five])).toBe(
      `الناتج ${FIVE}`,
    );
  });

  it("gives the text written against an expression to it, so a line can't break between them", () => {
    const comparison: Line = [
      { type: "text", text: "ثم و" },
      {
        type: "math",
        tokens: [
          { type: "number", value: -4 },
          { type: "operator", operator: "<" },
          { type: "number", value: 3 },
        ],
      },
      { type: "text", text: "، ثم" },
    ];
    const copy = structuredClone(comparison);
    expect(line(comparison)).toBe(
      'ثم <bdi dir="rtl" class="inline-block"><span class="inline-block">و<bdi dir="rtl">-٤</bdi></span> <span class="inline-block">&lt;\u00A0<bdi dir="rtl">٣</bdi>،</span></bdi> ثم',
    );
    // The line itself is left as it was.
    expect(comparison).toEqual(copy);
  });

  it("gives text written between two expressions to the first", () => {
    const plus: Line[number] = {
      type: "math",
      tokens: [
        { type: "number", value: 2 },
        { type: "operator", operator: "+" },
        { type: "number", value: 3 },
      ],
    };
    const drawn = (after: string) =>
      `<bdi dir="rtl" class="inline-block"><span class="inline-block"><bdi dir="rtl">٢</bdi> +\u00A0<bdi dir="rtl">٣</bdi>${after}</span></bdi>`;
    expect(line([plus, { type: "text", text: "،" }, plus])).toBe(
      `${drawn("،")}${drawn("")}`,
    );
  });

  it("gives text across a bold expression's edge to it, in its own weight", () => {
    const plus: Line[number] = {
      type: "math",
      tokens: [
        { type: "number", value: 2 },
        { type: "operator", operator: "+" },
        { type: "number", value: 3 },
      ],
    };
    const sum = (before: string, after: string) =>
      `<bdi dir="rtl" class="inline-block"><span class="inline-block">${before}<bdi dir="rtl">٢</bdi> +\u00A0<bdi dir="rtl">٣</bdi>${after}</span></bdi>`;
    // «نقرأ **`2 + 3`**.»: the period stays plain.
    const boldSum: Line = [
      { type: "text", text: "نقرأ " },
      { type: "strong", children: [plus] },
      { type: "text", text: ". ثم" },
    ];
    const copy = structuredClone(boldSum);
    expect(line(boldSum)).toBe(
      `نقرأ <strong>${sum("", '<span class="font-normal">.</span>')}</strong> ثم`,
    );
    expect(boldSum).toEqual(copy);
    // «**ثم و**`2 + 3`»: the letter stays bold.
    expect(
      line([
        { type: "strong", children: [{ type: "text", text: "ثم و" }] },
        plus,
      ]),
    ).toBe(`<strong>ثم </strong>${sum("<strong>و</strong>", "")}`);
    // Text in the expression's own weight is given as it is.
    expect(
      line([
        {
          type: "strong",
          children: [
            { type: "text", text: "و" },
            plus,
            { type: "text", text: "." },
          ],
        },
      ]),
    ).toBe(`<strong>${sum("و", ".")}</strong>`);
  });

  it("shows bold text with its math", () => {
    expect(
      line([
        {
          type: "strong",
          children: [{ type: "text", text: "نضرب " }, five],
        },
      ]),
    ).toBe(`<strong>نضرب ${FIVE}</strong>`);
  });
});

describe("LessonBlocks", () => {
  it("shows paragraphs and headings", () => {
    expect(
      blocks([
        { type: "heading", children: [{ type: "text", text: "مثال" }] },
        { type: "paragraph", children: [five] },
      ]),
    ).toBe(`<h2 class="text-lg font-bold">مثال</h2><p>${FIVE}</p>`);
  });

  it("numbers an ordered list in Arabic-Indic digits", () => {
    const html = blocks([
      { type: "list", ordered: true, items: [[five], [five]] },
    ]);
    expect(html).toMatch(/^<ol class="[^"]*list-\[arabic-indic\]/);
    expect(html).toContain(`<li>${FIVE}</li><li>${FIVE}</li></ol>`);
  });

  it("shows a bulleted list", () => {
    expect(blocks([{ type: "list", ordered: false, items: [[five]] }])).toMatch(
      new RegExp(`^<ul class="[^"]*list-disc[^"]*"><li>.*</li></ul>$`),
    );
  });

  it("shows a picture with its description", () => {
    const src = "data:image/svg+xml;base64,PHN2Zy8+";
    expect(blocks([{ type: "image", src, alt: "نقاط" }])).toBe(
      `<img src="${src}" alt="نقاط" class="h-auto max-w-full"/>`,
    );
  });
});
