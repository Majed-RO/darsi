import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BusyButton } from "./busy-button";

function render(props: { busy: boolean; disabled?: boolean }) {
  return renderToStaticMarkup(
    createElement(BusyButton, { type: "submit", ...props }, "أضف"),
  );
}

describe("BusyButton", () => {
  it("keeps its label, adds a spinner and is disabled and busy while busy", () => {
    const html = render({ busy: true });
    expect(html).toContain("أضف");
    expect(html).toContain('aria-busy="true"');
    expect(html).toMatch(/<button[^>]* disabled=""/);
    // The spinner comes first, so it's on the label's right (right to left),
    // and screen readers skip it.
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"[^>]*>.*<\/svg>أضف/);
  });

  it("is a plain enabled button otherwise", () => {
    const html = render({ busy: false });
    expect(html).not.toContain("aria-busy");
    expect(html).not.toContain('disabled=""');
    expect(html).not.toContain("<svg");
    expect(html).toContain("أضف");
  });

  it("can still be disabled for another reason", () => {
    const html = render({ busy: false, disabled: true });
    expect(html).toMatch(/<button[^>]* disabled=""/);
    expect(html).not.toContain("aria-busy");
  });
});
