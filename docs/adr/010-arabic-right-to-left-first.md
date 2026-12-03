# ADR 010: Arabic, right to left first, with all UI text in one file

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Darsi's interface is Arabic only. Right-to-left support that's added to a left-to-right app late tends to break in many small places: margins on the wrong side, icons pointing the wrong way, numbers and punctuation reordered. It's cheaper to build right to left from the first page.

UI text spread across components is hard to review, to keep consistent and to change. It also makes a second language, if one is ever needed, a search through every file.

The app runs on low-end phones and must work offline, so it can't depend on a font server at runtime, and it shouldn't send requests to third parties.

## Decision

- **Every page is Arabic and right to left:** `<html lang="ar" dir="rtl">` in the root layout. There's no left-to-right version and no language switch.
- **Tailwind classes are logical** (`ms-*`, `pe-*`, `start-*`, `text-start`), never `left` or `right` ones, so the layout follows the page's direction. Lint enforces it (`darsi/right-to-left` in `eslint.config.mjs`). What mathematics draws left to right, like a number line, sets `dir="ltr"` on its own element.
- **The font is IBM Plex Sans Arabic**, in weights 400, 500 and 700, loaded with `next/font/google`. Next.js downloads it at build time and serves it from Darsi's own domain, so phones never contact Google. The Arabic subset is preloaded; the Latin subset (the minus sign, Western digits) loads when a page uses it. If builds ever can't reach Google Fonts reliably, the font files are committed and loaded with `next/font/local` instead.
- **All UI text lives in `messages/ar.ts`**, one typed object. Pages and components read their words from it (`ar.practice.title`), never from literals.
  - Lint refuses text written straight into JSX in `app/` and `ui/`, as a child (`<h1>دَرْسي</h1>`) or in braces (`<h1>{"دَرْسي"}</h1>`), with `react/jsx-no-literals`.
  - `domain/` and the content root may not import `messages/`. They return codes, and the UI chooses the words.
  - Each rule has a test in `eslint.config.test.ts`.

## Consequences

- All the app's wording can be read and changed in one place, and TypeScript catches a missing or misspelled key.
- Right to left is the default everywhere from the first page, so it doesn't need a later rework.
- The lint rule doesn't see text in props (`aria-label`, `alt`) or inside expressions (`{ok ? "نعم" : "لا"}`). Review covers those.
- There's no i18n library. Text that needs a number or a plural becomes a small function in the messages file when the first one appears. Numbers are always shown with the number component ([ADR 011](011-digits-and-negative-numbers.md)).
- A second language later would be a second file of the same shape plus a way to choose it. That's out of scope now.
- Builds need to reach Google Fonts. Pages don't.
