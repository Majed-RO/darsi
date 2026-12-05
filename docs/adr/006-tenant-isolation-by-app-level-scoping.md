# ADR 006: Tenant isolation by app-level scoping, proven by isolation tests

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

Every teacher has a workspace (ADR 004), and everything a teacher creates (classes, subjects, and later students and their progress) belongs to it. One teacher must never see or change another workspace's data, even by guessing an ID.

The IDs come from the browser: a class's address, a form field, an argument bound to a Server Action. Anyone can send a Server Action a hand-made request, so a check that only hides a link or a button isn't a boundary. The usual way such a rule breaks is not a wrong design but one new query that forgets the workspace.

PostgreSQL's row-level security could enforce the rule in the database. It needs the workspace set on each connection for each request, which Prisma's pooled connections don't do on their own, and its failures are harder to see in tests.

## Decision

- **The workspace comes from the session, never from the browser.** Every teacher page and Server Action gets the teacher from `requireTeacher()` (ADR 004) and passes it to the use cases. An ID from the browser only names what to act on.
- **A use case is an exported function of a feature folder,** `server/<feature>/` (such as `server/classes/`). It takes the `Teacher` first, and every query is limited to `teacher.workspaceId`, directly or through a row already found in that workspace.
- **Another workspace's row is treated exactly like a missing one:** the use case returns `undefined` or a `…-not-found` result, and the page or Server Action calls `notFound()`. That shows the same page as an address that doesn't exist, so it never tells whether the row exists.
- **Helpers aren't exported from feature folders.** A helper several features need lives in a top-level `server/*.ts` file, such as `server/db-errors.ts`. `server/auth/` is left out: it finds the signed-in teacher from Clerk's session and takes no ID from the browser.
- **`server/isolation.int.test.ts` has one isolation case per use case.** Each runs with two workspaces: teacher B uses teacher A's IDs, gets "not found", and A's data doesn't change.
- **The guard test in the same file** imports every file of the feature folders, lists their exported functions, and fails if a use case has no isolation case, or a case names a use case that doesn't exist. A new use case can't be merged without its case.
- **An end-to-end test** checks the whole path once: teacher B opens teacher A's class address and gets the not-found page.
- Row-level security isn't used for now. It can be added later as a second layer, without changing the use cases.

## Consequences

- Forgetting the workspace in a new use case fails CI, instead of waiting for a reviewer to notice.
- The guard relies on the folder convention: exporting a helper from a feature folder makes the guard ask for an isolation case, so it must move to a top-level file. Exported constants and types are ignored.
- The guard checks that each use case has a case, not that the case is thorough. Reviews still read the isolation cases.
- The not-found check runs inside `<Suspense>`, after the page's prerendered part has been sent, so the response has status 200 with the not-found page and a `noindex` tag, as with ADR 004's redirects. An address that matches no route still gets a 404.
