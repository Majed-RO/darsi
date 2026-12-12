import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ar } from "@/messages/ar";

import { Loading } from "./loading";

describe("Loading", () => {
  it("is a status with a spinner and the loading text", () => {
    const html = renderToStaticMarkup(createElement(Loading));
    expect(html).toMatch(/^<p role="status"/);
    expect(html).toMatch(
      new RegExp(
        `<svg[^>]*aria-hidden="true"[^>]*>.*</svg>${ar.common.loading}</p>$`,
      ),
    );
  });

  it("takes another text", () => {
    const html = renderToStaticMarkup(
      createElement(Loading, { label: ar.common.checking }),
    );
    expect(html).toContain(ar.common.checking);
    expect(html).not.toContain(ar.common.loading);
  });
});
