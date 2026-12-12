import { describe, expect, it } from "vitest";

import { type LinkClick, needsServer } from "./reachable-links";

const current = new URL("https://darsi.example/teacher/classes/c1");

/** A plain main-button click on a link to `href`. */
function click(href: string, change: Partial<LinkClick> = {}): LinkClick {
  return {
    href: new URL(href, current).href,
    target: "",
    download: false,
    button: 0,
    modified: false,
    ...change,
  };
}

describe("needsServer", () => {
  it("is true for another page of Darsi in the same tab", () => {
    expect(needsServer(click("/teacher"), current)).toBe(true);
    expect(needsServer(click("/"), current)).toBe(true);
    expect(
      needsServer(click("/teacher?x=1", { target: "_self" }), current),
    ).toBe(true);
  });

  it("is true for the same page with another query", () => {
    expect(needsServer(click("/teacher/classes/c1?x=1"), current)).toBe(true);
  });

  it("is false for a jump within the page", () => {
    expect(needsServer(click("#students"), current)).toBe(false);
  });

  it("is false for another site", () => {
    expect(needsServer(click("https://clerk.example/"), current)).toBe(false);
  });

  it("is false when the browser opens the link elsewhere", () => {
    expect(needsServer(click("/teacher", { target: "_blank" }), current)).toBe(
      false,
    );
    expect(needsServer(click("/teacher", { modified: true }), current)).toBe(
      false,
    );
    expect(needsServer(click("/teacher", { button: 1 }), current)).toBe(false);
    expect(needsServer(click("/teacher", { download: true }), current)).toBe(
      false,
    );
  });
});
