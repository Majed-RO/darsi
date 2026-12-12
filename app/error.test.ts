import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ar } from "@/messages/ar";

import ErrorPage from "./error";
import { ErrorScreen } from "./error-screen";
import GlobalError from "./global-error";

// next/font only works inside Next.js's compiler.
vi.mock("./font", () => ({ htmlClassName: "font-class" }));

const props = { error: new Error("secret detail"), retry: () => {} };

/** The onClick handlers in an element tree, without rendering it. */
function clickHandlers(node: ReactNode): (() => void)[] {
  if (Array.isArray(node)) return node.flatMap(clickHandlers);
  if (!isValidElement<{ onClick?: () => void; children?: ReactNode }>(node)) {
    return [];
  }
  const own = node.props.onClick ? [node.props.onClick] : [];
  return [...own, ...clickHandlers(node.props.children)];
}

describe("the error page", () => {
  it("says what happened in Arabic, with try again and the way home", () => {
    const html = renderToStaticMarkup(createElement(ErrorPage, props));
    expect(html).toContain(
      `<h1 class="text-2xl font-bold">${ar.error.title}</h1>`,
    );
    expect(html).toContain(ar.error.body);
    expect(html).toMatch(
      new RegExp(`<button[^>]*type="button"[^>]*>${ar.error.retry}</button>`),
    );
    expect(html).toMatch(
      new RegExp(`<a[^>]*href="/"[^>]*>${ar.error.home}</a>`),
    );
  });

  it("never shows the error's details", () => {
    const html = renderToStaticMarkup(createElement(ErrorPage, props));
    expect(html).not.toContain("secret detail");
  });

  it("tries again through Next.js's retry", () => {
    const retry = vi.fn();
    const handlers = clickHandlers(ErrorScreen({ retry }));
    expect(handlers).toHaveLength(1);
    handlers[0]?.();
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe("the global error page", () => {
  it("brings its own Arabic right-to-left document with the app's font and a title", () => {
    const html = renderToStaticMarkup(createElement(GlobalError, props));
    expect(html).toMatch(/^<html lang="ar" dir="rtl" class="font-class">/);
    expect(html).toContain(`<title>${ar.error.title}</title>`);
    expect(html).toContain(ar.error.retry);
    expect(html).not.toContain("secret detail");
  });
});
