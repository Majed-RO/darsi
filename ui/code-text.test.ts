import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CodeText } from "./code-text";

describe("CodeText", () => {
  it("keeps Western digits and isolates them left to right", () => {
    expect(
      renderToStaticMarkup(createElement(CodeText, { value: "4829 1735" })),
    ).toBe(
      '<bdi dir="ltr" class="tracking-wider tabular-nums">4829 1735</bdi>',
    );
  });

  it("adds the class name", () => {
    expect(
      renderToStaticMarkup(
        createElement(CodeText, { value: "0427", className: "text-2xl" }),
      ),
    ).toContain('class="tracking-wider tabular-nums text-2xl"');
  });
});
