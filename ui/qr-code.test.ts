import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { encode } from "uqr";
import { describe, expect, it } from "vitest";

import { modulesPath, QrCode } from "./qr-code";

describe("modulesPath", () => {
  it("draws one square for each dark module, at its column and row", () => {
    expect(
      modulesPath([
        [true, false],
        [false, true],
      ]),
    ).toBe("M0 0h1v1h-1zM1 1h1v1h-1z");
  });

  it("is empty for a grid with no dark module", () => {
    expect(modulesPath([[false]])).toBe("");
  });
});

describe("QrCode", () => {
  const link = "https://example.test/sign-in#48291735";
  const html = renderToStaticMarkup(
    createElement(QrCode, { value: link, label: "رمز الدخول" }),
  );

  it("is an image with its label, for screen readers", () => {
    expect(html).toMatch(/^<svg role="img" aria-label="رمز الدخول"/);
  });

  it("draws the encoded link's grid, with a quiet zone, on white", () => {
    const { data, size } = encode(link, { ecc: "M", border: 4 });
    expect(html).toContain(`viewBox="0 0 ${size} ${size}"`);
    expect(html).toContain(
      `<rect width="${size}" height="${size}" fill="#fff">`,
    );
    expect(html).toContain(`<path d="${modulesPath(data)}" fill="#000">`);
    // The quiet zone: the first 4 rows have no dark module.
    expect(data.slice(0, 4).flat().some(Boolean)).toBe(false);
  });
});
