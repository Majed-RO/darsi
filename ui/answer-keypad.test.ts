import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NOTHING_TYPED, type TypedNumber } from "@/domain/typed-number";

import { AnswerKeypad } from "./answer-keypad";

function render(value: TypedNumber, disabled = false) {
  return renderToStaticMarkup(
    createElement(AnswerKeypad, {
      id: "answer",
      value,
      onChange: () => {},
      disabled,
    }),
  );
}

/** The keys' visible texts, in the order they're drawn. */
function keyTexts(html: string): string[] {
  return [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(
    (match) => match[1] ?? "",
  );
}

describe("AnswerKeypad", () => {
  it("has Arabic-Indic digit keys in a dialer's order, right to left, with minus and delete", () => {
    const html = render(NOTHING_TYPED);
    // The grid runs right to left, so ١ is on the top row's right.
    expect(html).toMatch(
      /<div dir="rtl" role="group" aria-label="لوحة الأرقام"/,
    );
    expect(keyTexts(html).filter((text) => text !== "")).toEqual([
      ..."١٢٣٤٥٦٧٨٩٠",
    ]);
    expect(html).toContain('aria-label="سالب"');
    expect(html).toContain('aria-label="احذف آخر رقم"');
  });

  it("shows the typed number right to left, so a minus is on the right", () => {
    const html = render({ digits: "53", negative: true });
    expect(html).toMatch(/<output[^>]*><bdi dir="rtl">-٥٣<\/bdi><\/output>/);
    expect(html).toMatch(/aria-label="سالب" aria-pressed="true"/);
  });

  it("asks for an answer until something is typed, a minus included", () => {
    expect(render(NOTHING_TYPED)).toContain("اكتب إجابتك");
    expect(render({ digits: "", negative: true })).not.toContain("اكتب إجابتك");
    expect(render({ digits: "0", negative: false })).not.toContain(
      "اكتب إجابتك",
    );
  });

  it("marks the minus key unpressed for a positive number", () => {
    expect(render({ digits: "7", negative: false })).toMatch(
      /aria-label="سالب" aria-pressed="false"/,
    );
  });

  it("labels the answer field", () => {
    expect(render(NOTHING_TYPED)).toMatch(
      /<label for="answer"[^>]*>إجابتك<\/label><output id="answer"/,
    );
  });

  it("disables every key while disabled", () => {
    const html = render(NOTHING_TYPED, true);
    expect(html.match(/<button[^>]* disabled=""/g)).toHaveLength(12);
  });
});
