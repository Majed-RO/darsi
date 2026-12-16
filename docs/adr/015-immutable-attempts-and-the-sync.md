# ADR 015: Immutable attempts, the sync and the server's re-check

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

A student answers questions on the phone, online or offline ([ADR 013](013-limited-offline.md), [ADR 019](019-practice-rounds.md)): the phone checks each answer itself and saves it as an attempt in that student's queue before the student sees the result. The answers must reach the server, where teachers will follow progress, and no answer may be lost or counted twice:

- A phone can send the same answers twice: a lost reply, a retry, two tabs, an old copy of the app still running after a deployment.
- A phone can be offline for days, or hold answers for several students who took turns on it; one of them may have been signed out, had their PIN reset or been deleted meanwhile.
- The phone's verdict can't be trusted blindly: its code or content may be old, and a request can be forged. But an answer the server doubts is still evidence of what the student did.

## Decision

### The `Attempt` table

- **One row per answer, never changed.** Its ID is the UUID the phone made, so storing an answer twice is impossible: the insert skips IDs already there (`ON CONFLICT DO NOTHING`), including when two requests send the same answers at the same moment. A trigger refuses every `UPDATE`; deleting the student (a cascade) is the only way to remove a row.
- **It keeps everything the phone recorded** (domain/attempt.ts): the kind, the content place and version, the skill, the template and its version and level, the seed and the numbers it gave, the try, the hints seen, the answer, the phone's verdict, the misconception and, for an ambiguous wrong answer, the misconceptions it matched, and when the student answered. The server adds its own verdict (`serverCorrect`), a `flagged` mark, the class's subject (`subjectId`) and when it received the answer (`receivedAt`, its own clock).
- **CHECK constraints repeat the domain's rules** (the kinds, a grade from 1 to 12, a level from 1 to 3, the seed's range, one or two tries, up to two hints, the content version's form, the ambiguous list's rule), and an answer the server couldn't check is always flagged. Each has a test.
- **The subject's foreign key is `NO ACTION`,** not `SET NULL`: setting it would change the row, which the trigger refuses, and deleting a class deletes its students' answers in the same statement anyway.
- Indexes serve a student's answers on a skill in order, a student's answers as they arrived, and the subject's foreign key.

### `POST /api/sync`

- **A Route Handler, not a Server Action** (app/api/sync/route.ts): a phone's offline copy of the app can be older than the deployment, and a Server Action's ID changes with each build, while an address stays.
- **The student comes from the session cookie only** ([ADR 005](005-student-sign-in.md)). No session, an expired or revoked one (a PIN reset), or a deleted student gets `401`.
- **Only Darsi's own pages may call it:** a request whose `Origin` isn't Darsi's gets `403`. The cookie is `SameSite=Strict` too, so another site's request carries no session.
- **The payload has a format version** (domain/sync.ts): `{ version, attempts }`, at most 50 answers (a round makes at most 10, and none when none waits), and a body of at most 256 kB. A request that isn't exactly that format gets `400`, and one carrying another student's answer gets `403`; nothing of either is stored, since the app never sends one.
- **The attempt's schema accepts only what the database can store** (domain/attempt.ts): a template version within a 4-byte integer, and no NUL character in text, which PostgreSQL can't hold. So an answer the schema accepts is never refused by the database, and the phone, which checks its answers against the same schema before sending, leaves any other one waiting instead of sending a batch that would fail every time.
- **The answer** lists the IDs of the request's answers the server now has, stored by this request or an earlier one, the payload's version, and the student's subjects, so a subject the teacher adds reaches the phone without a new sign-in.

### The re-check

- **The server checks each answer again** (domain/recheck.ts, pure, run by the server with its own copy of the content's templates): it makes the item again from the template, its version and the seed, and checks the answer as the phone did.
- **An answer is stored and flagged, never dropped,** when the server's verdict or misconception differs from the phone's (`serverCorrect` holds the server's), or the server can't check it: a template it doesn't have, another version of the template, a seed that gives it other numbers, an answer the template's kind doesn't take (`serverCorrect` is null). An answer whose content isn't one of the class's subjects is stored and flagged with no subject.
- **The insert is one statement in a short transaction.** The answers are received when that statement starts (`receivedAt`'s default is `statement_timestamp()`, not the transaction's start), after two limits are set: 30 seconds for the insert (`statement_timeout`) and 30 seconds of waiting idle inside the transaction (`idle_in_transaction_session_timeout`), such as a stalled connection before the `COMMIT`, past which the database ends the transaction and stores nothing. They keep the time between receiving an answer and its becoming visible short, but they don't bound it: each limit covers one stretch, and the `COMMIT` itself can take longer. So the pull doesn't rely on time alone. Reading answers by the time they arrived, with an overlap window of a few minutes, finds almost all of them at once; what guarantees the rest is its count check: the phone compares its number of a student's answers from the server with the server's, and reads them all again when they differ, so an answer that becomes visible late is still pulled, at the next sync.

### The phone's side

- **The phone sends a student's waiting answers** (client/sync.ts), oldest first, 50 at a time, until none waits. Only the IDs the server says it has leave the queue; whatever fails stays for the next sync. A batch the server stores none of stops the sync rather than being sent again at once. An answer saved in a form the server wouldn't accept is left waiting rather than blocking the others.
- **It syncs** when the practice app opens, when the phone comes back online or the regular check finds the server reachable again (the phone can say it's online all along, on Wi-Fi without internet), and when a round ends; one sync runs at a time, and a request during one starts another when it ends. It sends nothing while the phone is offline or the server can't be reached (client/connection.ts).
- **With no answer waiting, one request still goes,** so its answer brings the student's subjects: a student whose class had none at sign-in has nothing to answer, and would otherwise wait for a new sign-in.
- **A `401` keeps the queue** and, when answers were waiting, opens the sign-in page with `?switch`, which forgets the phone's current student, so the page doesn't send them straight back; signing in again sends the answers. With none waiting, an ended session changes nothing until an answer has to go. The sync names whose session ended after `#` in that address (`#ended=<id>`, client/session-ended.ts), and the sign-in page signs out only that student, inside its one-tab-at-a-time lock: if another student signed in meanwhile, in another tab, they stay signed in and the practice app opens. The part after `#` never reaches the server or its logs, needs no storage, and the page removes it at once, so a switch the sync asks for is always checked; only the student's own "Not you?" switches without naming anyone. A switched-out student's answers wait on the phone the same way, and go when they next sign in.

## Consequences

- No answer is lost or counted twice, whatever a phone sends again, and the queue empties only of what the server confirmed.
- Teachers' progress views and the evidence for content work read the server's verdict, and flagged answers show where the phone and the server disagreed.
- Pulling a student's answers from the server to another phone, and clearing deleted students from a phone, are separate parts of the sync, built on the time each answer was received.
- Changing the payload means a new format version, which the server can keep reading beside the old one while old copies of the app are still in use.

## Tests

- Unit: the re-check on every item and answer the phone could save (a property: it always agrees), and each problem it flags; the phone's sync (batches, partial and failed batches, `401`, offline, the subjects refreshed, an unreadable saved answer) and when it runs.
- Integration: an answer sent twice, or by two syncs at once, is stored once; what's stored; the flags; another student's answer refused; the trigger and every CHECK; the Route Handler's sessions, origin, format, batch and body limits; deleting a student deletes their answers; the isolation guard covers the sync's use case.
- End to end: answers given offline wait, survive a reopened page and are sent once when the connection returns; a switched-out student's answers are sent when they sign in again; after a PIN reset, the sync gets `401`, the sign-in page opens, and signing in again sends the waiting answer.
