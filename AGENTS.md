# AGENTS.md — Darsi (دَرْسي)

Instructions for AI coding sessions on this repo. `CLAUDE.md` only imports this file, so edit this one.

## Detailed instructions

The project's plans and detailed instructions are kept outside this repo. If `private/plans/AGENTS.md` exists on this machine, **read it before anything else and follow it**; paths in that file are relative to `private/plans/`. If it doesn't exist, work only from this file and ask the owner before making product decisions.

## Working agreement

- **Discussion with the owner is in English** (Arabic when the owner writes in Arabic or asks for it). **Every file is written in English.** The product UI is Arabic, right-to-left.
- **The owner must see every code change:** edit code with the editor's edit tools, never with shell scripts, so each change appears as a diff. Files that tools write themselves (scaffolding, lockfiles, generated migrations) are reviewed in the Source Control view instead.
- **Be direct.** If an idea, scope or timeline seems unrealistic, say so and explain the cost.

## Rules that must not be broken

- **`private/` is in `.gitignore` and must never be committed or pushed.** No plans, prices, account details, contacts or business notes in this repo.
- **Commits use this repo's local git identity** (the owner's GitHub name and GitHub's no-reply email). Don't change it, and don't commit with another identity.
- **License:** the code is under **FSL-1.1-ALv2** (`LICENSE`). The content folder gets its own license file, **all rights reserved**.
- **All content is written from scratch.** No text, examples, exercises or images from official curricula or other third-party materials.
- **No real student data** in the repo, logs, screenshots, test fixtures or AI prompts.
- **AI and students:** nothing that identifies a student is ever sent to an AI; a person reviews every piece of AI-written content before students see it; students don't interact with AI at runtime.
- **AI runs cost money.** Ask the owner before running any paid AI call.
- **Team practices:** one PR per feature, conventional commits, CI (lint, typecheck, tests) on every PR, review by CodeRabbit. Technical decisions are recorded as ADRs in `docs/adr/`.
- **No AI `Co-Authored-By` trailer** in commits or squash-merge messages. AI assistance is disclosed once, in the README.

## Stack

- **App:** Next.js 16 (App Router), React 19, TypeScript strict
- **UI:** Tailwind CSS v4 + shadcn/ui
- **Data and validation:** Prisma + PostgreSQL (Neon), Zod
- **Offline:** an installable PWA with a service worker and IndexedDB
- **Testing, CI and hosting:** Vitest, Playwright, GitHub Actions, Vercel

## Architecture rules

The code is one Next.js app whose top-level folders are layers: `app/` (thin routes), `server/` (use cases and the database), `client/` (browser-only code for the offline practice app), `domain/` (pure rules shared by the phone and the server) and `ui/` (components). What each layer may import is in [ADR 002](docs/adr/002-modular-monolith-with-a-pure-domain-layer.md) and enforced by ESLint; each rule is tested in `eslint.config.test.ts`. In short:

- `domain/` and the content root are pure: no I/O, framework or browser code; time and randomness are passed in.
- `client/` never imports `server/`, and the practice app has no Server Actions. Its screens are one page, `/practice`, chosen by the address's hash (`domain/practice-address.ts`), and its lessons come inside that page, so they all open offline. Pages about Darsi itself are screens of it too, opened from the side menu of the header every student page has (`app/(student)/app-header.tsx`) ([ADR 018](docs/adr/018-the-practice-app.md)).
- A practice round stores nothing but attempts: the student's level in a skill is worked out again from their saved attempts (`domain/practice-round.ts`), and every answer is saved as an attempt before the student sees whether it was right. Numbers are typed on `ui/answer-keypad.tsx`, whose minus key turns the sign on and off; feedback texts that take turns go through `messages/in-turn.ts`. What a question shows after each answer (misconception messages, hints, the worked solution, a suggested review, the second explanation) is decided by `domain/feedback.ts`, and the screen only follows it ([ADR 019](docs/adr/019-practice-rounds.md)).
- A unit's diagnostic is worked out from its attempts too (`domain/diagnostic.ts`): which skill it asks next, each skill's result and where the student starts. The unit lists the skills it tests first (`diagnostic` in `unit.ts`), and the rules never name a skill. The student meets it as "the starting point" (`starting-point-screen.tsx`), never as a test: no score, and nothing says whether an answer was right ([ADR 020](docs/adr/020-the-diagnostic.md)).
- So is a student's progress: each skill's state and when its review is due (`domain/mastery.ts`), and the one thing to suggest next, with its reason (`domain/learning-path.ts`). A skill passed in the diagnostic, or assumed from it, is known but never called mastered; a hint never counts against a student; and no skill is ever locked. The screens get both from `pathIn`, and show a state by an icon that differs by its shape and is explained in words (`ui/skill-state-icon.tsx`) ([ADR 016](docs/adr/016-mastery-and-the-learning-path.md)).
- Answers reach the server only through `POST /api/sync` (`app/api/sync/route.ts`, the payload in `domain/sync.ts`, the phone's side in `client/sync.ts`): the student comes from the session cookie, the server checks each answer again (`domain/recheck.ts`) and stores it once by the phone's ID, and an answer it doubts is stored and flagged, never dropped. Each answer of the sync brings back a page of the student's answers, as their phones recorded them, so their level follows them to another phone. A stored `Attempt` never changes (a trigger refuses every `UPDATE`); a change to the payload gets a new format version, and the server keeps reading the old one. A deleted student leaves the phone through `POST /api/students/check` (`client/students-check.ts`), which takes IDs with sign-in codes, needs no session and answers IDs only ([ADR 015](docs/adr/015-immutable-attempts-and-the-sync.md)).
- Clerk is imported only in `app/(teacher)/`, `server/auth/` and `proxy.ts`, so student pages never load it. Every teacher page and Server Action gets the teacher from `requireTeacher()`, never from an ID sent by the browser ([ADR 004](docs/adr/004-clerk-for-teachers-with-an-allowlist.md)).
- Students sign in with their code and PIN through `server/auth/student-sign-in.ts`; anything that acts for a student gets them from the session cookie (`studentForSession`), never from an ID sent by the browser. The sign-in page and the practice app move between each other with full page loads, so no PIN stays in a hidden page ([ADR 005](docs/adr/005-student-sign-in.md)).
- A student's practice screens are behind the app lock (`app-lock.tsx`, `client/app-lock.ts`, the rules in `domain/app-lock.ts`): the phone checks the PIN itself on every opening and after 10 minutes without use. A screen that was open stays mounted, hidden, while it's locked, so nothing in it is lost; the sync and the students check run outside the lock; and a new screen that shows anything of the student's goes inside it. An E2E test that opens a second tab, or moves the clock, types the PIN with `unlock` ([ADR 021](docs/adr/021-the-app-lock.md)).
- Every exported function of a `server/<feature>/` folder is a use case: it takes the `Teacher` first, keeps every query inside the teacher's workspace, and answers another workspace's row like a missing one. Each one needs a case in `server/isolation.int.test.ts`, whose guard fails otherwise, so helpers stay unexported or go in a top-level `server/*.ts` file ([ADR 006](docs/adr/006-tenant-isolation-by-app-level-scoping.md)).
- A new version of the practice app downloads in the background and is used only while a practice page is loading, before it shows anything (`client/update.ts`), never in a page in use or while another practice page is open; the message it sends the service worker (`client/update-request.ts`) must keep its form, since the page is always the older of the two ([ADR 013](docs/adr/013-limited-offline.md)).
- Use logical Tailwind classes (`ms-*`, `pe-*`, `start-*`, `text-start`), never `left`/`right` ones.
- All UI text lives in `messages/ar.ts`; lint refuses text written straight into JSX in `app/` and `ui/` ([ADR 010](docs/adr/010-arabic-right-to-left-first.md)).
- Nothing waits blank or looks frozen: every `<Suspense>` fallback is `ui/loading.tsx`, every form's submit button is `ui/busy-button.tsx`, and a teacher form wraps its Server Action in `catchConnectionLoss` (`app/(teacher)/teacher/connection.ts`) so a dropped connection is shown in the form instead of the error page. Pages that need the server send nothing unless the phone is online and the server answers a 5-second check first (`whenReachable` in `client/connection.ts`; in airplane mode, on Wi-Fi without internet or behind a computer's virtual adapters, a request can wait for a minute or more), and show `app/offline-notice.tsx` when it fails; the teacher pages check links the same way (`app/reachable-links.tsx`). That refusal is only for requests that are useless without the server: the practice app keeps working offline, and whatever it must send (answers, through the sync) waits in the phone's queue until the connection returns, never refused.
- Every number on screen goes through `ui/number-text.tsx` (Arabic-Indic digits, isolated right to left, so -5 is drawn "٥-", minus on the right, as in the school books), every expression through `ui/math-text.tsx` (read right to left, subtraction drawn longer than a negative's minus, kept on one line when it fits, and otherwise broken only before `=`, `<` or `>`), and typed digits go through `toWesternDigits` before they're checked ([ADR 011](docs/adr/011-digits-and-negative-numbers.md)). The exception is sign-in codes and PINs, which are codes, not amounts: they go through `ui/code-text.tsx` (Western digits, left to right, [ADR 017](docs/adr/017-students-codes-pins-and-deletion.md)).
- Every table that holds a student's data references `Student` with `onDelete: Cascade`, so deleting a student removes everything of theirs in one statement; extend the deletion test with each such table ([ADR 017](docs/adr/017-students-codes-pins-and-deletion.md)).
- Content is files in a content root (`content-sample/` unless `CONTENT_DIR` names another), laid out as `<curriculum>/<subject>/grade-<n>/<unit>/`, with each grade's `grade.ts` listing its units in teaching order. `pnpm content:build` checks it and writes `.content/`, which the app imports only through `@content/*`. In lessons, every number is math in backticks, written with Western digits in reading order; a negative's minus is attached to its number, and subtraction has a space on each side; an absolute value is written between bars (`|-3|`), never inside other bars. Each skill's `templates.ts` holds its item templates (`domain/item.ts`), whose texts are written like a lesson's with `{name}` placeholders inside math, and may draw a number line under them (`domain/number-line.ts`, never giving the answer away); a `templates.test.ts` beside it checks every template with `testTemplates` from `test/item-templates.ts`, and the seeded generator in `domain/rng.ts` must never change. A template's misconceptions name entries of the subject's `misconceptions.ts` (`domain/misconception-library.ts`), which are retired, never deleted; a wrong answer two misconceptions give is attributed to none, and a skill's ID is unique within its subject. Once a subject has a `patterns.ts` (`domain/exercise-pattern.ts`), every template names the exercise pattern it follows and must fit it (skill, level, answer kind, misconceptions); a pattern describes a question's structure, and a template is never a book's question with other numbers ([ADR 007](docs/adr/007-content-as-files.md)).

## Commands

Node 24 (`nvm use`) and pnpm (pinned in `package.json`). Copy `.env.example` to `.env.local` once.

| Command | What it does |
|---|---|
| `docker compose up -d` | Starts the local PostgreSQL database (needed by `dev`, `test:int` and `test:e2e`) |
| `pnpm dev` | Runs the app at http://localhost:3000 |
| `pnpm content:build` | Checks the content root and writes `.content/`; `dev`, `build`, `typecheck` and the tests run it first (the tests with `--test`, which builds the sample into `.content-test/`, so they always see the sample and never replace what `dev` shows). Run it again after editing content during `dev` |
| `pnpm lint` | ESLint, including the architecture rules |
| `pnpm typecheck` | TypeScript, with Next.js route types |
| `pnpm test` | Unit tests (`*.test.ts`); add `--coverage` for the coverage report |
| `pnpm test:int` | Integration tests (`*.int.test.ts`) against the local database, one database per worker |
| `pnpm test:content` | The item template tests of the content root `CONTENT_DIR` names (`pnpm test` already runs the sample's) |
| `pnpm test:e2e` | Playwright on a production build (run `pnpm exec playwright install chromium` once). Needs the keys of a Clerk development instance in `.env.local`; it creates its test users there |
| `pnpm db:migrate` | Creates and applies a migration after a schema change |
| `pnpm db:seed` | Fills the local database with synthetic data |
| `pnpm report` | Saves an evaluation report of one student's practice in `private/evaluation/`. A person runs it, in a terminal of their own: an AI never runs it on real answers, nor reads a report ([ADR 022](docs/adr/022-the-evaluation-report.md)) |
| `pnpm format` | Formats every file with Prettier |
| `pnpm build` | Production build |

A pre-commit hook formats and lints the staged files. CI runs the same checks on every pull request, and Vercel's build checks that it uses the right database before migrating (ADR 003).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
