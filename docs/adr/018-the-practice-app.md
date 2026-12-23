# ADR 018: The practice app: the student's subjects, screens in one page, and lessons inside it

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

The practice app is where students read lessons and, later, practise. Several earlier decisions shape it:

- **It works offline** ([ADR 013](013-limited-offline.md)): the service worker keeps one static page, `/practice`, and only that page and its files. A second page would need its own cache rule, and a page the phone never opened wouldn't be there offline.
- **It talks to the server only through the sync endpoint** ([ADR 002](002-modular-monolith-with-a-pure-domain-layer.md)): no Server Actions, which a copy cached on a phone would break after the next deployment.
- **A class has subjects that point to content** ([ADR 014](014-classes-and-subjects.md)), and the content may hold many subjects, grades and curricula ([ADR 007](007-content-as-files.md)). A student should see their own class's subjects, not everything the content has.
- **Lessons are compiled JSON** ([ADR 007](007-content-as-files.md)), small enough that a whole grade is about 20 KB compressed.

## Decision

### The student's subjects

- **Sign-in sends the content of the class's subjects** (curriculum, subject and grade, in the class's order) with the signed-in student (`server/auth/student-session.ts`), and the phone stores them with the student (`client/store.ts`). The practice app shows only those.
- **A student stored before subjects were sent** has none on the phone; the app asks them to sign in once more. No new store version is needed, because the field is optional.
- **A subject whose content the build doesn't have is left out**, so a subject removed from the content disappears instead of breaking the app.

### Screens in one page

- **The screens live in `/practice`, chosen by the address's hash,** which never reaches the server, so all of them come from the one cached page:

  | Address | Screen |
  |---|---|
  | `/practice` | The student's subjects, always first, even with one subject |
  | `/practice#guide` | How learning in Darsi works: one guide for every subject, opened from the first screen and from each subject |
  | `/practice#palestine/math/grade-7` | A subject: its units as headings, each with what to do next in it and its skills in order, with where the student is in each ([ADR 016](016-mastery-and-the-learning-path.md)) |
  | `/practice#palestine/math/grade-7/<unit>` | A unit's starting point: a welcome, its diagnostic's questions, then where to start ([ADR 020](020-the-diagnostic.md)) |
  | `/practice#palestine/math/grade-7/<unit>/<skill>` | A skill's lesson, with its quick check |

- **The addresses follow the content's folders** and are read and written by `domain/practice-address.ts`, with a property test that every screen's address opens the same screen. An address the app doesn't recognize, or a subject that isn't the student's, opens the first screen; a lesson that no longer exists opens its subject.
- **Links change the hash, so the phone's back button walks back up** screen by screen. Each new screen opens at the top with the focus on its title, as a new page would, so a screen reader starts there.
- **Prerequisite skills are marked "من صف سابق" (from an earlier grade), and draft units as drafts** (drafts only exist outside production).

### Lessons inside the page

- **The static page reads `catalog.json` and `units.json` when it's built,** checks them with the content schemas, and passes the subjects with their units to the practice app as props. The service worker already keeps the page, so the lessons open offline with no request, cache rule or failure screen of their own.
- **Every phone gets all the built content,** not only its student's subjects. That's about 20 KB compressed per grade today. When a second subject or grade has content, each unit becomes its own cached file, loaded for the student's subjects only. The content version still travels with each unit, so attempts can record it.
- **Lessons are drawn by `ui/lesson-content.tsx`,** and every expression in them by `ui/math-text.tsx` ([ADR 011](011-digits-and-negative-numbers.md)), which the question screen, hints and worked solutions will reuse.

## Consequences

- One page and one cache entry hold the whole practice app, so offline works the same for every screen, and the existing offline tests cover them.
- The screens are plain links with a hash: no router, and nothing Next.js keeps hidden between pages.
- A subject the teacher adds reaches the phone at the student's next sign-in, until the sync answer refreshes the subjects.
- A deployment re-downloads the page with all its content, even when only one unit changed. That's small now, and is what moving to per-unit files would fix.
- The page grows with the content. Every build prints the size of what the phone keeps, which shows when it's time to split.
