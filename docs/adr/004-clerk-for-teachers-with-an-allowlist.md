# ADR 004: Clerk for teacher sign-in, with an email allowlist in the app

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

Teachers manage their classes from the teacher pages, so they need a secure sign-in with an email address. Students sign in another way, with a class code, their first name and a PIN, because children have no email; that's a separate decision.

Several constraints shape how:

- **Who may be a teacher:** for now only invited people may become teachers. An authentication service can restrict sign-ups, but what it offers depends on its plan, and the guarantee shouldn't depend on a dashboard setting.
- **The practice app:** it's cached on students' phones and must stay small and work offline, so it can't carry or contact an authentication service.
- **The framework:** Next.js 16 with `cacheComponents`, where reading the request (cookies, headers) must happen inside `<Suspense>`, and where middleware is now called a proxy (`proxy.ts`).
- **Clerk's own advice** (Clerk 7): check access in each page, layout and Server Action, not by matching paths in the proxy, because path matching can drift from how Next.js routes a request.

## Decision

- **Clerk signs teachers in**, with an email address and a one-time code: no passwords and no social sign-in. Sign-up is invite-only in Clerk's dashboard, where teacher accounts are created, so Darsi has no sign-up page. Darsi uses Clerk's development instance for now.
- **An allowlist in the app decides who is a teacher.** `TEACHER_EMAILS` (comma-separated, compared in lowercase) is validated in `env.ts`. `resolveTeacher()` in `server/auth` checks it on every request:
  - a known teacher's stored email must still be on the list, so taking an email off the list locks that person out at once;
  - at a first sign-in, Clerk is asked for the profile. A verified primary email on the list gets a user, a workspace and an owner membership; anyone else sees a "not allowed" page, and nothing is stored. Other addresses on the Clerk account aren't considered: a teacher signs in with one email, and that's the one stored.
- **The first sign-in creates its rows in one transaction.** `ensureWorkspace()` makes the user, the workspace and the membership with one nested create. If the same teacher's first requests arrive together, the unique `clerkUserId` lets one commit; the other rolls back whole, so no empty workspace is left behind, and returns the first one's workspace.
- **Clerk stays in the teacher pages:**
  - `ClerkProvider` is in `app/(teacher)/layout.tsx`, not in the root layout;
  - `proxy.ts` runs Clerk's middleware on `/teacher` paths only, and decides nothing: it only makes the session readable and names the sign-in page;
  - `requireTeacher()` (`server/auth/current-teacher.ts`) is the only code that reads Clerk's session. Every teacher page and Server Action calls it and gets the signed-in teacher, or sends the visitor to the sign-in or "not allowed" page;
  - a lint rule refuses `@clerk/*` imports outside `app/(teacher)/`, `server/auth/`, `proxy.ts` and `e2e/`, and an end-to-end test checks that the home and student pages send no request to Clerk.
- **With `cacheComponents`,** `ClerkProvider` is used without its `dynamic` option, so it reads nothing from the request. Clerk's `<SignIn>` and everything that needs the teacher sit in `<Suspense>`, so the rest of each page is prerendered.
- **In Arabic, right to left:** Clerk's own Arabic translation, completed by our texts in `messages/ar.ts` for what it leaves in English or names "Darsi" in Latin letters. The code boxes run left to right, like the code in the email.
- **Tests:**
  - integration tests pass a made-up Clerk profile to `resolveTeacher()` and never contact Clerk. They cover the allowlist, unverified emails, a removed email, and the first-sign-in race, both with simultaneous requests and with a second connection that holds the same teacher uncommitted;
  - end-to-end tests use test users of Clerk's development instance (`+clerk_test` emails, whose code is always 424242), created by the global setup when they're missing, and Clerk's testing token. CI reads the instance's keys from secrets.

## Consequences

- Darsi stores no passwords and sends no codes itself; Clerk handles codes, sessions and bot protection.
- Nobody becomes a teacher unless the allowlist names them, whatever Clerk's settings allow.
- Teacher sign-in depends on Clerk's servers, which also serve its screens at runtime. If Clerk is down, teachers can't sign in; students are unaffected. The end-to-end tests need a connection to Clerk too.
- A visitor who is signed out, or isn't a teacher, is redirected after the page's prerendered part has been sent, because the check runs inside `<Suspense>`.
- The email stored at the first sign-in isn't updated when it changes in Clerk; there are no webhooks yet.
- A few things stay in English: Clerk's "Secured by Clerk" and "Development mode" marks, and its emails.
- The service worker precaches all of Next.js's static files (ADR 013), so Clerk's client code for the teacher pages (about 50 KB compressed) is also downloaded on a student's phone, though it never runs there. Precaching only the practice app's own files will fix that.
- Pull requests from forks skip the end-to-end tests, and Dependabot's pull requests need their own copy of the two secrets.
- Moving to Clerk's production instance needs a domain and new keys, and the teacher accounts created there again, since sign-up stays invite-only. Clerk gives those accounts new user IDs, so each stored `clerkUserId` must be updated to the new one, matched by email, before the teachers sign in. Otherwise a teacher's first sign-in would create a second, empty workspace beside their real one.
