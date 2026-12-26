import { describe, expect, it } from "vitest";

import type { Item } from "@/domain/item";
import { fillText } from "@/domain/item-text";

import { hasLongOption } from "./question-parts";

/** A choice question with these options, written as a template writes them. */
function choice(...options: string[]): Item {
  return {
    options: options.map((text, index) => ({
      index,
      text: fillText(text, { a: -12, b: -7 }),
    })),
  } as Item;
}

describe("hasLongOption", () => {
  it("finds an option that is a sentence longer than a line", () => {
    expect(
      hasLongOption(choice("لأن `{a}` أبعد عن الصفر من العدد `{b}`.", "صفرًا")),
    ).toBe(true);
  });

  it("counts a sentence's expressions and bold words", () => {
    expect(
      hasLongOption(choice("نجمع `{a} + {b} = {b} + {a}`، **والناتج** `{a}`.")),
    ).toBe(true);
  });

  it("leaves short words and long expressions large", () => {
    expect(hasLongOption(choice("موجبًا", "سالبًا", "صفرًا"))).toBe(false);
    expect(
      hasLongOption(choice("`({a} + {b}) + {a} = {a} + ({b} + {a})`")),
    ).toBe(false);
    expect(hasLongOption(choice("`{a}`، `{b}`، `{a}`، `{b}`، `{a}`"))).toBe(
      false,
    );
  });

  it("is false for a question without options", () => {
    expect(hasLongOption({} as Item)).toBe(false);
  });
});
