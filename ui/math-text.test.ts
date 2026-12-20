import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { MathToken } from "@/domain/content";
import { parseMath } from "@/domain/math-expression";

import { MathText, SUBTRACTION_SIGN, WORD_JOINER } from "./math-text";

/** The markup for an expression written as in a lesson's backticks. */
function render(source: string, className?: string): string {
  const parsed = parseMath(source);
  if (!parsed.ok) throw new Error(`Not an expression: ${source}`);
  return renderToStaticMarkup(
    createElement(MathText, { tokens: parsed.tokens, className }),
  );
}

const SUBTRACTION = `<span class="font-bold">${SUBTRACTION_SIGN}</span>`;
const BAR_OPEN = `<span class="me-[0.15em]">|${WORD_JOINER}</span>`;
const BAR_CLOSE = '<span class="ms-[0.15em]">|</span>';

describe("MathText", () => {
  it("isolates the expression right to left, in reading order, every number through NumberText", () => {
    expect(render("4 + -7 = -3")).toBe(
      '<bdi dir="rtl"><bdi dir="rtl">٤</bdi> + <bdi dir="rtl">-٧</bdi> = <bdi dir="rtl">-٣</bdi></bdi>',
    );
  });

  it("draws subtraction with its own sign, never a negative number's minus", () => {
    expect(render("-2 - 3")).toBe(
      `<bdi dir="rtl"><bdi dir="rtl">-٢</bdi> ${SUBTRACTION} <bdi dir="rtl">٣</bdi></bdi>`,
    );
    expect(SUBTRACTION_SIGN).not.toBe("-");
  });

  it("puts no space inside brackets", () => {
    expect(render("(2 + 3) × 4")).toBe(
      '<bdi dir="rtl">(<bdi dir="rtl">٢</bdi> + <bdi dir="rtl">٣</bdi>) × <bdi dir="rtl">٤</bdi></bdi>',
    );
  });

  it("draws an absolute value's bars with a small gap inside, and no space", () => {
    expect(render("|-3| + 2")).toBe(
      `<bdi dir="rtl">${BAR_OPEN}<bdi dir="rtl">-٣</bdi>${BAR_CLOSE} + <bdi dir="rtl">٢</bdi></bdi>`,
    );
    expect(render("(2 + |-3|) × 4")).toBe(
      `<bdi dir="rtl">(<bdi dir="rtl">٢</bdi> + ${BAR_OPEN}<bdi dir="rtl">-٣</bdi>${BAR_CLOSE}) × <bdi dir="rtl">٤</bdi></bdi>`,
    );
  });

  it("shows every other sign as it is", () => {
    const tokens: MathToken[] = ["÷", "<", ">"].map((operator) => ({
      type: "operator",
      operator: operator as "÷" | "<" | ">",
    }));
    expect(renderToStaticMarkup(createElement(MathText, { tokens }))).toBe(
      '<bdi dir="rtl">÷ &lt; &gt;</bdi>',
    );
  });

  it("passes the class name on", () => {
    expect(render("5", "text-lg")).toBe(
      '<bdi dir="rtl" class="text-lg"><bdi dir="rtl">٥</bdi></bdi>',
    );
  });
});
