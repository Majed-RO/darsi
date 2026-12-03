import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NumberText } from "./number-text";

function render(value: number, className?: string): string {
  return renderToStaticMarkup(createElement(NumberText, { value, className }));
}

describe("NumberText", () => {
  it("isolates a negative number right to left, so the minus is drawn on the right", () => {
    expect(render(-5)).toBe('<bdi dir="rtl">-٥</bdi>');
  });

  it("isolates positive numbers and zero too", () => {
    expect(render(12)).toBe('<bdi dir="rtl">١٢</bdi>');
    expect(render(0)).toBe('<bdi dir="rtl">٠</bdi>');
  });

  it("passes the class name on", () => {
    expect(render(-3, "font-bold")).toBe(
      '<bdi dir="rtl" class="font-bold">-٣</bdi>',
    );
  });
});
