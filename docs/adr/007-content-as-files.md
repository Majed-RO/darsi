# ADR 007: Content as files, checked and compiled at build time

- **Status:** Accepted
- **Date:** 2026-12-08; the grade's unit order and `units.json` added on 2026-12-10

## Context

Darsi's lessons, skill maps and, later, question templates are written by people (with AI help that a person reviews), and the practice app needs them on the phone to work offline. Several constraints shape where they live and how the app reads them:

- **Review:** every change to the content must be visible and reviewable, like code, with its history kept.
- **Licensing:** the code is public, but the real content is all rights reserved and kept in a separate private repository. The public repository needs content of its own so anyone can run, test and see the app.
- **Many subjects, grades and curricula:** nothing in the format may assume one subject, one grade or one country's curriculum.
- **Math in Arabic:** expressions are read right to left, digits are shown as Arabic-Indic digits, and a negative number's minus sign must never be confused with subtraction.
- **Offline:** the phone gets a whole unit at once and must know when its copy is out of date.
- **No surprises in production:** a mistake in the content (a missing lesson, a broken prerequisite, an unreviewed lesson in a published unit) must stop the build, not reach a student.

## Decision

### Layout

A **content root** is a folder laid out as `<curriculum>/<subject>/grade-<n>/<unit>/`:

```text
LICENSE.md
<curriculum>/                    for example palestine
  <subject>/                     for example math
    subject.ts                   the subject's title
    grade-<n>/                   1 to 12
      grade.ts                   the grade's units, in teaching order
      <unit>/                    for example order-of-operations
        unit.ts                  title, published, the skills in order
        skills/<skill>/lesson.md one lesson per skill
        assets/<name>.svg        pictures the lessons use
```

- **IDs are folder names:** lower-case kebab-case, at most 60 characters. Names starting with `.` or `_` are skipped at every level, so notes and work in progress can sit beside the content.
- **`subject.ts`, `grade.ts` and `unit.ts` are TypeScript modules** whose default export `satisfies` a type from `domain/content.ts`, so the editor checks them while they're written. The build validates them again with Zod. Like `domain/`, the content root is pure: it may import only types, from `domain/`.
- **The order of units** is the list in `grade.ts`, which the catalog and the app follow. Every unit folder must be listed once, and every listed unit must have its folder. A grade with no unit folders yet may leave `grade.ts` out, so a new grade's empty folder builds.
- **The skill map** is the list of skills in `unit.ts`, each with a kind (`prerequisite` or `core`) and the skills it needs. Every skill listed must have its folder and lesson, and every skill folder must be listed. `domain/skill-map.ts` refuses duplicates, unknown or repeated prerequisites, and cycles.
- **A lesson** is Markdown with front matter: `reviewed`, the `objective` and a `check` question with its answer. The body allows paragraphs, `##` headings, lists (not nested; a numbered one starts at 1), bold text, inline math and SVG pictures from the unit's `assets/` folder with alt text. Anything else (HTML, links, tables, other headings) fails the build with its line number.

### Math in lessons

- **Every number is math, written in backticks:** `` `8 - 3 × 2 = 2` ``. A digit outside backticks, in any script, fails the build, so every number on screen goes through the app's number display.
- **Western digits, in reading order:** the author writes `` `4 + -7 = -3` `` and the app draws it right to left with Arabic-Indic digits.
- **The minus sign is decided by spacing:** a minus attached to its number makes a negative number (`-7`); subtraction has a space on each side (`8 - 3`). Anything else, such as `8 -3` or `8-3`, fails the build as unclear. `-0` fails too.
- **Supported today:** whole numbers, `+ - × ÷ = < >` and brackets, parsed by `domain/math-expression.ts` into tokens. A lesson's compiled tree holds the tokens, never the source text, so the app draws math without parsing it again.
- **Front matter values that start with math must be quoted** (`answer: "`20`"`), because YAML refuses a value starting with a backtick; the build explains this when it happens.

### The build

- **`pnpm content:build`** (`scripts/content/`) reads the content root, checks everything, compiles each lesson to a JSON tree and writes a git-ignored `.content/` folder: `catalog.json` (every subject, grade and unit, with titles), one bundle per unit (`units/<curriculum>/<subject>/grade-<n>/<unit>.json`), and every bundle together in `units.json`, which the practice page reads ([ADR 018](018-the-practice-app.md)). It prints every problem it finds, not only the first, each with its file, and its line when the problem is on one (a skill map's problems, such as a cycle, name `unit.ts` only). Each run writes to a temporary folder of its own and renames it, so a failed build never leaves half a folder, and two builds running at once don't remove each other's files. A folder it can't read, or one that disappears during the build, stops the build rather than being left out; only `skills/` and `assets/` may be missing.
- **The app imports the output through the fixed alias `@content/*`** (in `tsconfig.json` and the Vitest config), whichever content root it came from, and parses it again with the same Zod schemas.
- **`dev`, `build`, `typecheck` and the test commands run the content build first.** The unit and integration tests build the sample whatever `CONTENT_DIR` says, because they check the sample's subjects, and into their own folder (`pnpm content:build --test` writes `.content-test/`, where Vitest's `@content` alias points), so running them never replaces what `pnpm dev` is showing. During `pnpm dev`, run `pnpm content:build` again after editing content.
- **Each unit has a content version:** the first 16 hex digits of a SHA-256 over the unit's files and their paths. The phone compares it to know when its copy is out of date. It changes when a file changes, is added, removed or renamed, and doesn't depend on the order files are read in.
- **Review:** a lesson says `reviewed: true` once a person has reviewed it. A unit with `published: true` must have only reviewed lessons, or the build fails.
- **Drafts:** a unit with `published: false` is a draft. Production builds leave drafts out (their subject and grade stay in the catalog); previews and local runs include them, so they can be tried before they're published.
- **License:** every content root must have its own `LICENSE.md`, or the build fails. The sample's license is all rights reserved, not the code's.

### Which content a build uses

- **`CONTENT_DIR`** names the content root. Without it, the build uses `content-sample/`, the public sample: small demo units, enough to run and test every feature. One of them is a draft, so it never reaches production, that shows negative numbers and subtraction for the tests of how they're drawn.
- **The real content** lives in a private repository. On Vercel, `scripts/deploy/fetch-content.ts` downloads it before the build, as a tarball of the branch's latest commit, into `CONTENT_DIR` (`private/content`, which git ignores), using `CONTENT_REPO_TOKEN`: a fine-grained GitHub token that can only read that repository's contents. The script logs the commit it fetched and never the token. `CONTENT_REPO` and `CONTENT_REF` can name another repository or branch. Locally, the real content is a clone in the same folder: `CONTENT_DIR=private/content pnpm dev`.
- **Production fails without the real content:** a production build with no `CONTENT_DIR`, no token, or a failed download stops, so the sample can never be deployed to students.
- **A preview without the token falls back to the sample** and says so in the build log, so a contributor's preview (a fork, say) still builds. Strictly, it falls back because `CONTENT_DIR` doesn't exist: on Vercel, `private/` is never part of the checkout, so without the token it's always missing. A machine with a clone there builds from the clone. A preview **with** the token stops when the download fails, like production: it's the early warning that the token was revoked or the repository can't be reached, before a merge fails to deploy.
- **The fetch refuses dangerous targets:** `CONTENT_DIR` must be a folder inside the project other than the project itself and the sample, because the folder is emptied before the download.
- **The content repository runs the same build in its own CI,** against the public engine, so a content change is checked before it reaches a deployment.

### How the format grows

The layout, the build and the bundles don't depend on the subject or the grade, so new subjects, grades and curricula are new folders. What grows with them:

- **New notation:** fractions, decimals, powers or variables are new token kinds in `domain/math-expression.ts` and the compiled schema, each with its build checks and its display. Existing lessons keep compiling, because the current tokens don't change.
- **New answer kinds** are added to the schemas with their checking rules, in `domain/`.
- **Streams or tracks** within a grade (for example in upper grades) are separate subject folders with their own titles, so the layout doesn't change.
- **A second curriculum** needs a name of its own on screen: two curricula can both have a subject titled "الرياضيات" for the same grade, and the teacher's choices would look the same. When one is added, each curriculum folder gets a `curriculum.ts` with its title, and the choices show it.

A change that would break existing content (a renamed field, a removed token kind) needs a migration of the content in the same change, checked by the content repository's CI.

## Consequences

- Content is reviewed like code: every change is a diff with a history, and the build catches structural mistakes before a person reviews the text.
- The app never reads the content root at runtime. It imports compiled JSON, so pages stay static.
- The public repository runs and tests fully with the sample; no one needs access to the real content to contribute to the engine.
- Production depends on GitHub at build time: if GitHub is down or the token is revoked, deployments fail (the running deployment is unaffected). The token has no expiry, so it must be deleted and replaced at once if it's ever exposed.
- Reordering units is a one-line change in `grade.ts`, and a unit added without listing it fails the build instead of appearing in the wrong place.
- Writing math in backticks with exact spacing takes some getting used to; the build's messages point to the line and say what to write instead.
- `.content/` is generated, so a fresh clone must run `pnpm content:build` (or any command that runs it) before the editor sees the `@content` imports.
