# ADR 007: Content as files, checked and compiled at build time

- **Status:** Accepted
- **Date:** 2026-12-08; the grade's unit order and `units.json` added on 2026-12-10; item templates and their review page added on 2026-12-11; the misconception library and skill IDs unique within a subject added on 2026-12-14; the second explanation, ambiguous answers in attempts and number lines in templates' texts added on 2026-12-15; the exercise pattern library, an absolute value's bars and the review page's table of contents added on 2026-12-20; the skills a unit's diagnostic tests added on 2026-12-22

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
    misconceptions.ts            the subject's misconception library
    patterns.ts                  the subject's exercise pattern library
    grade-<n>/                   1 to 12
      grade.ts                   the grade's units, in teaching order
      <unit>/                    for example order-of-operations
        unit.ts                  title, published, the skills in order, the diagnostic's list
        skills/<skill>/lesson.md one lesson per skill
        skills/<skill>/another-way.md     optional: a second explanation
        skills/<skill>/templates.ts       the skill's item templates
        skills/<skill>/templates.test.ts  their property tests
        assets/<name>.svg        pictures the lessons use
```

- **IDs are folder names:** lower-case kebab-case, at most 60 characters. Names starting with `.` or `_` are skipped at every level, so notes and work in progress can sit beside the content.
- **`subject.ts`, `grade.ts` and `unit.ts` are TypeScript modules** whose default export `satisfies` a type from `domain/content.ts`, so the editor checks them while they're written. The build validates them again with Zod. Like `domain/`, the content root is pure: it may import only types, from `domain/`. Template tests also import the test helper, `test/item-templates.ts`.
- **The order of units** is the list in `grade.ts`, which the catalog and the app follow. Every unit folder must be listed once, and every listed unit must have its folder. A grade with no unit folders yet may leave `grade.ts` out, so a new grade's empty folder builds.
- **The skill map** is the list of skills in `unit.ts`, each with a kind (`prerequisite` or `core`) and the skills it needs. Every skill listed must have its folder and lesson, and every skill folder must be listed. `domain/skill-map.ts` refuses duplicates, unknown or repeated prerequisites, and cycles.
- **The diagnostic's list** (`diagnostic` in `unit.ts`, optional) names the core skills the unit's diagnostic tests first, in the unit's order, at most 8; the build refuses any other list, and the unit's bundle carries it to the phone ([ADR 020](020-the-diagnostic.md)).
- **A skill's ID is unique within its subject,** across all its units and grades, not only within its unit, so it names one skill wherever it's used: a student's progress in it, or a suggestion to review it. It describes the skill (`compare-integers`), never its position, and doesn't change once answers point to it. A prerequisite must be a skill of the same unit, so a skill serves as a prerequisite in one unit only. Naming a skill of another unit or grade as a prerequisite isn't supported yet.
- **A lesson** is Markdown with front matter: `reviewed`, the `objective` and a `check` question with its answer. The body allows paragraphs, `##` headings, lists (not nested; a numbered one starts at 1), bold text, inline math and SVG pictures from the unit's `assets/` folder with alt text. Anything else (HTML, links, tables, other headings) fails the build with its line number.
- **A second explanation,** `another-way.md`, is optional: the skill explained another way (with a picture instead of the rule, say), offered to a student who gets the skill's easiest questions wrong ([ADR 019](019-practice-rounds.md)). It's written and checked like a lesson's body, pictures included, and its front matter is `reviewed` only, since the objective and the quick check are the lesson's. A skill's folder holds only `lesson.md`, `another-way.md`, `templates.ts` and `templates.test.ts`; anything else, such as a misspelled name, fails the build rather than being left out.

### Math in lessons

- **Every number is math, written in backticks:** `` `8 - 3 × 2 = 2` ``. A digit outside backticks, in any script, fails the build, so every number on screen goes through the app's number display.
- **Western digits, in reading order:** the author writes `` `4 + -7 = -3` `` and the app draws it right to left with Arabic-Indic digits.
- **The minus sign is decided by spacing:** a minus attached to its number makes a negative number (`-7`); subtraction has a space on each side (`8 - 3`). Anything else, such as `8 -3` or `8-3`, fails the build as unclear. `-0` fails too.
- **An absolute value is written between two bars:** `` `|-3| = 3` ``, `` `|4 - 9|` ``, `` `(|-3| + 2) × 4` ``. The two bars look the same, so the parser works out which side each one is and its token says so. Bars inside bars fail the build, because `|2 + |3| + 4|` could be read two ways, and so do empty bars, a bar without its pair, and bars that cross a bracket, such as `(|2)|`. A minus after a closing bar follows the same rule as after a bracket: `|3| - 3` is subtraction, and `|3|-3` fails as unclear.
- **Supported today:** whole numbers, `+ - × ÷ = < >`, brackets and an absolute value's bars, parsed by `domain/math-expression.ts` into tokens. A lesson's compiled tree holds the tokens, never the source text, so the app draws math without parsing it again.
- **Front matter values that start with math must be quoted** (`answer: "`20`"`), because YAML refuses a value starting with a backtick; the build explains this when it happens.

### Item templates

Practice questions are generated, not written one by one. A skill's `templates.ts` exports its **item templates**: each turns a **seed** into an item (its numbers, then its question, answer and feedback), so a student never runs out of questions, and the server can make the same item again from what an answer records and check it itself.

```ts
export const addThenMultiply = {
  id: "add-then-multiply",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "number",
  ranges: { a: [2, 9], b: [2, 9], c: [2, 9] },
  generate: (random) => ({ a: random.int(2, 9), b: random.int(2, 9), c: random.int(2, 9) }),
  derived: ({ b, c }) => ({ bc: b * c }),
  answerOf: ({ a, b, c }) => a + b * c,
  question: "ما ناتج `{a} + {b} × {c}`؟",
  misconceptions: [
    { id: "left-to-right", answerOf: ({ a, b, c }) => (a + b) * c, message: "…" },
    { id: "added-instead", answerOf: ({ a, b, c }) => a + b + c, message: "…" },
  ],
  hints: ["…", "…"],
  solution: ["نضرب أولًا: `{b} × {c} = {bc}`.", "ثم نجمع: `{a} + {bc} = {answer}`."],
} satisfies ItemTemplate<"a" | "b" | "c">;

const templates = [addThenMultiply];
export default templates;
```

- **The interface is in `domain/item.ts`,** and a template imports only its type. Templates are code, because a generator and an answer are calculations; they use only the `random` they're given, so a seed always gives the same item.
- **The seed** is a whole number from 0 to 2³² − 1. The generator (`domain/rng.ts`, mulberry32) **never changes**: its test pins its output, because every stored answer is re-checked from its seed. A template's **version** goes up whenever its numbers or its answer change, since only the current version can be re-checked.
- **Answer kinds:** `number` (a whole number typed on Darsi's keypad, read in any digit script and with any minus sign by `domain/answer.ts`), `compare` (`<`, `=` or `>`), `true-false`, and `choice` (2 to 4 options, shown in a seeded order; the answer is the option's position in the template's list, whatever order it was shown in).
- **Levels:** each template is level 1 (easy), 2 or 3 (hard). A skill's templates start at level 1 and skip none; the highest is the skill's top level. Practice moves between levels by the student's answers.
- **Misconceptions** are wrong answers the template can calculate, each with a message and the ID of an entry of the subject's misconception library, which says what the belief is and what to review (see below).
- **Pattern:** a template's `pattern` names the entry of the subject's exercise pattern library that its question follows (see below). It's left out while the subject has no library.
- **Bounds:** a template has at most 20 numbers in its ranges, each name at most 60 characters, and at most 20 misconceptions, far above what a skill needs: every answer records its item's numbers and, when ambiguous, the misconceptions it matched, and the sync sends answers back to phones in pages that must fit in one response ([ADR 015](015-immutable-attempts-and-the-sync.md)).
- **Texts are data:** the question, options, two hints, messages and the worked solution's steps are strings written like a lesson's lines (math in backticks, `**bold**`, no digit outside math), with `{name}` placeholders inside math for the item's numbers, the `derived` ones, and, in a number question's solution only, `{answer}`. The phone fills them in and needs no parser beyond `parseMath`. A negative value fills in attached to its digits, so `{a} - {b}` with `b = -3` reads `5 - -3`.
- **The conclusion of a true/false question, a comparison or a choice** (added on 2026-12-26): the solution's steps serve every answer, so they can't say which one is right. Such a template may give a `conclusion`, a text for each answer (`true` and `false`; `"<"`, `"="` and `">"`; or, for a choice, a list in the options' order), and the one for the item's answer is shown as the solution's last step. Each must be true of every item with that answer: "isn't larger", say, when the two numbers may also be equal. On every item, the checks fill the one it shows, and look for numbers the others name that it doesn't have, so a rare answer's text can't hide such a mistake.
- **Number lines:** the question, a misconception message, a hint or a step of the worked solution may be `{ text, numberLine }` instead of a string, and the line is drawn under its text; options stay plain texts. The drawing (`domain/number-line.ts`) gives the line's `from`, `to` and `step` (1 if not given), its `points` and its `arcs`, each number being the name of one of the item's numbers (with `answer` only in the worked solution) or a whole number written out:

  ```ts
  {
    text: "ابدأ من `{a}`، وتحرّك نحو الأعداد السالبة.",
    numberLine: { from: -10, to: 10, step: 2, points: [{ at: "a" }] },
  }
  ```

  The template sets the range, computing it in `derived` when it depends on the item, so the range never hints at a marked number. Every tick shows its number, with at most 13 ticks (−6 to 6, or −60 to 60 by tens: what fits a small phone's width); a wider range takes a bigger step. When the ticks are more than 1 apart, small unlabelled marks show the whole numbers between them, on a line that spans at most 45 (`MAX_MARKED_SPAN`; a longer one has none, see [ADR 011](011-digits-and-negative-numbers.md)). A point shows its number, unless `label: false`, for "which number is marked?" questions: then it must sit on a tick, whose number it hides, or on a small mark, read by counting from the numbers beside it. An arc joins two numbers and shows its length unless `label: false`; with `arrow: true` it's a move from `from` to `to`. Filling a drawing checks it: names the item has, a line from the smaller number to the larger in whole steps, the tick limit, every point and arc end on the line, no two points in one place, no arc of no length.
- **A drawing never gives the answer away,** since labelled ticks make every point readable. In the question, the answer may only be a point that hides its number, never a point that shows it, an arc's end or an arc's length; in hints and misconception messages, none of these, not even a hidden point; in the worked solution, anything. For a choice, the answer is the number the right option shows alone, if it shows one. `itemProblems` checks this on every seed it's given, so the build, the template tests (2,000 seeds) and the review page all refuse a drawing that does, including by coincidence, such as an answer equal to one of the question's own numbers.
- **Review:** each template has one `reviewed` flag for all its texts. A published unit must have every template reviewed.
- **Tests:** a `templates.test.ts` beside each `templates.ts` calls `testTemplates` (`test/item-templates.ts`) with one `check` per template: the answer calculated by the test, apart from the template, which is compared with the template's over 2,000 seeds; and examples on which each misconception must be recognized. The same run checks that the numbers stay in their declared ranges, the same seed gives the same item, every text fills and reads, every number line can be drawn and shows the answer only where it may, choices never show two options alike, and no hint's text shows the answer on the examples. It also prints, for each template with two misconceptions or more, how often over those seeds two of them give the same wrong answer. `pnpm test` runs the sample's; `pnpm test:content` runs those of the content root `CONTENT_DIR` names, for the content repository's CI.
- **Attempts:** `domain/attempt.ts` describes the record each answer becomes: why the item was given (`practice`, `suggested-review`, `review` or `diagnostic`), the unit's place and content version, the skill, the template, its version and level, the seed and the numbers, the try, the hints seen, the answer, the result, the library entry of the misconception it was attributed to, and, for an ambiguous answer, the entries it matched.

### The misconception library

A **misconception** is a mistaken belief students are known to hold, such as adding two numbers instead of multiplying them. It can show up in many skills and templates, so each subject writes its beliefs once, in its **misconception library**, `<curriculum>/<subject>/misconceptions.ts` (`domain/misconception-library.ts`), and templates name them:

```ts
export default [
  {
    id: "added-instead",
    title: "يجمع بدل أن يضرب",
    belief: "يجمع العددين بدل أن يضربهما، كأن الضرب جمعٌ لمرة واحدة.",
    review: ["multiply"],
    reviewed: true,
    source: "teaching",
  },
] satisfies MisconceptionsFile;
```

- **An entry** has an ID, a short title for teachers, the belief described, the skills to suggest reviewing when it repeats (none, one or several), `reviewed`, and its `source`: `teaching` (teaching knowledge) or `observed` (seen in Darsi's answers). Its title and belief are written like template texts, with no placeholders, since they belong to no item.
- **A template's misconception** keeps what depends on the template's numbers: the wrong answer the belief gives (`answerOf`) and the message the student sees. Its `id` names the entry, at most once per template, and an attempt that matches it records that ID. So a belief is one misconception in every template and skill, and its answers can be counted and followed across them.
- **Review skills:** each must be a prerequisite, directly or through another, of every skill that uses the entry, except the review skill itself: there the student is already practising it, so it isn't suggested. That lets one entry serve the skill it's about and the skills that build on it.
- **An ambiguous answer is attributed to none.** A wrong answer that two or more of a template's misconceptions give doesn't say which belief the student holds, and the wrong one would suggest reviewing the wrong skill, so it gets the general message. Its attempt still lists the entries it matched, so it isn't mistaken for an answer no misconception foresaw. A misconception's test examples must give an answer no other misconception gives, and the template tests report how often the misconceptions collide, so a template where it's frequent gets other numbers.
- **Entries are never deleted, and their IDs never reused,** because attempts name them. An entry no longer used is marked `retired: true`, and no template may use it.
- **The file is optional** while no template of the subject names a misconception, so a new subject, or one whose grades have no units yet, builds.

### The exercise pattern library

An **exercise pattern** is a kind of question students are asked, such as "two numbers and the result are related: find the missing one". Students meet the same kinds of question in class and in their books, so practice that covers them feels familiar, and a skill practised only through direct questions isn't well tested. Each subject describes its patterns once, in its **exercise pattern library**, `<curriculum>/<subject>/patterns.ts` (`domain/exercise-pattern.ts`), and templates name them:

```ts
const book = { title: "…", grade: 3, edition: "…" };

export default [
  {
    id: "missing-factor",
    skills: ["multiply"],
    archetype: "يُعطى ناتج الضرب وأحد العددين، ويُطلب العدد الآخر.",
    purpose: "reasoning",
    levels: [2, 3],
    answer: { book: ["number"], darsi: ["number"] },
    misconceptions: ["added-instead"],
    variation: { varies: "…", stays: "…", avoid: "…" },
    source: "book",
    places: [{ book, lesson: "5-2", pages: [64, 65] }],
    reviewed: true,
  },
] satisfies PatternsFile;
```

- **A pattern is a structure, never a question.** Its `archetype` says what's given and what's asked, and its `variation` what changes from one question to the next, what stays, and what to avoid, such as a book's own story. A template follows the pattern with numbers, situations and words of its own: a book's question with other numbers is still the book's. The texts are written like a misconception entry's, in the curriculum's language.
- **Purpose:** `direct` (apply a rule or a definition), `application` (use it in a situation), `reasoning` (think about the rule itself) or `problem-solving` (several steps, or a decision).
- **Answer:** the formats the books ask it in, and the answer kinds Darsi asks it in. The books have formats Darsi doesn't (an ordered list, a written explanation), so a pattern may be asked in another kind that keeps what it assesses, and one with no kind yet stays in the library without templates, so the gap is visible.
- **Source:** `book`, with every place it's used (the book with its grade and edition, the lesson, the printed pages), or `own`, for a pattern Darsi made. The grade is the book's, since a unit's prerequisite skills may follow an earlier grade's book.
- **A template must fit its pattern:** its skill, its level and its answer kind are among the pattern's, and so are its misconceptions, so a mistake found while writing a template is added to the pattern too.
- **A pattern may name a skill that isn't written yet,** so a whole book can be described before its units are. A misspelled skill is caught when a template follows the pattern.
- **Retired, not deleted:** a pattern no longer used is marked `retired: true`, and no template may follow it. Answers don't record patterns, so a template may move to another pattern without a new version.
- **The file is optional,** so a subject can be started without it. Once a subject has one, even empty, every template of the subject names a pattern.

### The build

- **`pnpm content:build`** (`scripts/content/`) reads the content root, checks everything, compiles each lesson to a JSON tree and writes a git-ignored `.content/` folder: `catalog.json` (every subject, grade and unit, with titles), one bundle per unit (`units/<curriculum>/<subject>/grade-<n>/<unit>.json`), every bundle together in `units.json`, which the practice page reads ([ADR 018](018-the-practice-app.md)), and each subject's misconception library in `misconceptions.json` and exercise pattern library in `patterns.json`. It prints every problem it finds, not only the first, each with its file, and its line when the problem is on one (a skill map's problems, such as a cycle, name `unit.ts` only). Each run writes to a temporary folder of its own and renames it, so a failed build never leaves half a folder, and two builds running at once don't remove each other's files. A folder it can't read, or one that disappears during the build, stops the build rather than being left out; only `skills/` and `assets/` may be missing.
- **The app imports the output through the fixed alias `@content/*`** (in `tsconfig.json` and the Vitest config), whichever content root it came from, and parses it again with the same Zod schemas.
- **`dev`, `build`, `typecheck` and the test commands run the content build first.** The unit and integration tests build the sample whatever `CONTENT_DIR` says, because they check the sample's subjects, and into their own folder (`pnpm content:build --test` writes `.content-test/`, where Vitest's `@content` alias points), so running them never replaces what `pnpm dev` is showing. During `pnpm dev`, run `pnpm content:build` again after editing content.
- **Each unit has a content version:** the first 16 hex digits of a SHA-256 over the unit's files and their paths. The phone compares it to know when its copy is out of date. It changes when a file changes, is added, removed or renamed, and doesn't depend on the order files are read in.
- **Review:** a lesson, a second explanation, a template, a misconception entry or an exercise pattern says `reviewed: true` once a person has reviewed it. A unit with `published: true` must have only reviewed lessons, second explanations and templates, and its templates may name only reviewed misconceptions and patterns, or the build fails.
- **Skill IDs:** the build refuses a skill ID that another unit of the same subject already uses, in any grade, naming both units.
- **Misconceptions:** the build loads each subject's `misconceptions.ts`, checks it against its schema and refuses an entry defined twice. A template's misconception must name an entry of its subject's library that isn't retired, and each of the entry's review skills must be a prerequisite of the template's skill, unless it's that skill.
- **Exercise patterns:** the build loads each subject's `patterns.ts`, checks it against its schema and refuses a pattern defined twice, or one whose misconceptions aren't in the subject's library or are retired (a retired pattern may keep a retired one). In a subject with a library, it refuses a template that names no pattern, or one that's missing or retired, and a template that doesn't fit its pattern, saying each reason.
- **Templates:** the build loads each skill's `templates.ts` and checks it against its schema, requires at least one template and a `templates.test.ts` beside it, refuses an ID used twice and levels with a gap, and makes 20 items from each template, so a broken one can't reach a deployment even if its tests weren't run. Templates aren't written to `.content/` as JSON, because they're code: the build writes `.content/templates.ts` instead, a module that imports every built skill's `templates.ts` (drafts only when they're built), which the app imports as `@content/templates`. ESLint skips the generated module.
- **The template review page,** `/dev/templates`, shows every built skill's lesson, its second explanation if it has one, and its templates, with up to three items of each (fewer only at the last seeds) and all their texts (question, options, answer, each misconception's entry title, answer, message and the skills it suggests reviewing, hints, solution; a misconception whose message no student sees on that item, because it gives the right answer there or the same answer as another, as `checkAnswer` decides, is listed apart with the reason instead), with their number lines, drawn as a student sees them, then each subject's misconception library with every entry's texts, review skills, source and state, and its exercise pattern library with every pattern's fields, the skills not written yet and the templates that follow it. A unit holds a lot of text, so the page opens on a table of contents (on a wide screen, a column that stays in view), with each skill's number of templates and how many the build would refuse; each skill and each library is a section that opens on demand, one at a time, with links to its lesson and templates and to the skills before and after it. The address's `#` names the open section, so a reload, a content edit or the next examples keep the reviewer's place. Each template shows its pattern, and each skill how many of its templates serve each purpose, with a warning when its top level has only direct questions: a report, not a build failure, since some skills have nothing else to ask. A template is checked against its pattern by the build's own rules (`patternProblems` in `domain/exercise-pattern.ts`): one the build would refuse shows every reason, isn't counted or listed under the pattern, and doesn't hide the warning. `?from=` picks the seeds, and "أمثلة أخرى" shows the next ones, going back to 0 after the last. Each item first passes the build's checks, and one that fails, or a template that throws, shows the problem instead of breaking the page. It's how a person reviews texts before setting `reviewed: true`, and it imports the content's own `templates.ts` files, so a template's edit shows at once (a lesson's or a library's edit, or a new skill, after `pnpm content:build`). Only `pnpm dev` serves it: every production build, previews included, answers 404, which an E2E test checks.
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
