# ADR 002: A modular monolith with a pure domain layer

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Darsi has two very different kinds of pages:

- **Teacher pages** are online only. They read and change data on the server, and are best rendered on the server.
- **The student practice app** runs on low-end phones and must keep working when the connection drops. Answers are checked on the phone, stored there, and sent to the server later. The server must not trust what the phone sends, so it checks every answer again.

The same rules therefore have to run in two places: checking an answer, giving feedback, deciding when a skill is mastered, building a practice round. If those rules were written twice, or mixed with database and browser code, the phone and the server would sooner or later disagree.

The project is built by one developer and hosted on a single platform. Several services, packages or deployments would add work without solving a real problem at this size.

## Decision

Darsi is **one Next.js application**, organized as a modular monolith. Its top-level folders are layers with strict rules about what each may import:

| Layer | Responsibility | May import |
|---|---|---|
| `app/` | Routes, layouts, Server Actions, the sync Route Handler. Parse the input, call one use case, render | `server/`, `client/`, `ui/`, `domain/` |
| `server/` | Use cases: who the caller is, permissions, transactions, the database | `domain/`, the content root, Prisma |
| `client/` | Browser-only code for the practice app: the phone-side store, sync, content loading | `domain/`, the content root |
| `domain/` | **Pure rules and calculations**, shared by the phone and the server | Nothing with I/O |
| `ui/` | Shared UI components | `domain/` |
| Content root, imported as `@content` | Units, skills, lessons and item templates, as files | Types from `domain/` only |

`domain/` is pure: no database, no network, no browser APIs, no framework. **Time and randomness are passed in** (a `now` argument and a seeded random generator), so the same input always gives the same output, on the phone and on the server, in a test or in production.

The rules that matter most are **enforced by ESLint** in `eslint.config.mjs`, not only by convention:

- `domain/` and the content root may not import Prisma, Next.js, React, Clerk, the server, the client, Node's built-in modules or an AI client, may not use dynamic `import()`, and may not use browser globals or reach globals through `globalThis`.
- `domain/` and the content root may not read the clock or create randomness: no `Date.now()`, no `new Date()` without arguments, no `performance` or `Temporal.Now`, no `Math.random()`, no `crypto` random values.
- The content root may import only types from `domain/`.
- `client/` may not import `server/`.
- The practice app may not use Server Actions or import `server/`. It talks to the server only through the sync endpoint, so a copy of the app cached on a phone keeps working after a new deployment.

Each of these rules has a test, `eslint.config.test.ts`, that proves it fires where it should and stays quiet where it shouldn't, so a mistake in the lint configuration can't silently switch a rule off.

## Consequences

- The rules that decide what a student sees are plain functions with fast, exhaustive unit tests, and the phone and the server run exactly the same code.
- Breaking a layer rule fails the lint step, in the editor and in CI, before review.
- One codebase, one build and one deployment keep the project cheap to run and simple to change.
- Folder boundaries are weaker than separate packages: they hold only as long as the lint rules are right, which is why the rules are tested.
- If a part ever needs to run on its own (for example a separate sync service), `domain/` can be moved out without change, because it depends on nothing.
