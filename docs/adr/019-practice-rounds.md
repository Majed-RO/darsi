# ADR 019: Practice rounds: levels worked out from attempts, a second try, and Darsi's answer keypad

- **Status:** Accepted
- **Date:** 2026-12-13

## Context

Students practise a skill with questions made on the phone from the skill's item templates ([ADR 007](007-content-as-files.md)). Each template has a difficulty level, from 1 (easy) up to the skill's top level, and practice should adapt to the student: harder questions for a student who answers well, easier ones for a student who struggles. Several constraints apply:

- **Practice works offline** ([ADR 013](013-limited-offline.md)): every answer is saved on the phone as an immutable attempt, sent later by the sync. Nothing else about a student's practice is stored, on the phone or the server.
- **The practice app is one cached page** whose screens are chosen by the address's hash ([ADR 018](018-the-practice-app.md)).
- **Numbers are shown in Arabic-Indic digits, a negative with its minus on the right** ([ADR 011](011-digits-and-negative-numbers.md)), and a child shouldn't need the phone's keyboard or a change of keyboard language to answer.

## Decision

### A round

- **A round is 5 questions from one skill,** at the address `/practice#<curriculum>/<subject>/grade-<n>/<unit>/<skill>/practice`, opened from the skill's lesson. `domain/practice-address.ts` reads and writes it like the other screens.
- **The level steps between questions** (`domain/practice-round.ts`): 2 right answers in a row, each on the first try without a hint, move the student up one level; a question finally wrong (both tries wrong) moves them down one; a right answer on the second try, or after a hint, keeps the level and starts the run again. The level never goes below 1 or above the skill's top level.
- **The level is never stored.** A round starts from the level worked out again from the student's saved practice attempts on the skill, question by question in the order they were answered, so a reload or a closed tab loses nothing, and the run of right answers carries from one round to the next. Each attempt records its question's level, so a change of the content doesn't change the past: a level the skill no longer has is capped at its top level today. A question the student left after a wrong first try is skipped.
- **Each question comes from a template at the student's level** (or the nearest level below that has one), with a new seed from the browser's secure random numbers, and never repeats a question the round already had when another can be found. A seed for which a template fails gets another seed.
- **A wrong first answer allows a second try;** after a second wrong answer, the right answer is shown. Misconception messages, hints and worked solutions build on this.
- **Every answer is saved as an attempt before the student sees whether it was right.** If saving fails, the student is told and can try again; the attempt is the same, so it's stored once.
- **The skill's templates are imported by the practice app's own code** (`@content/templates`), since they're code, not data the page could pass to it.
- **A round started for one student never saves answers for another:** the screen starts over when the phone's current student changes, in this tab or another.

### Darsi's answer keypad

- **A number is typed on `ui/answer-keypad.tsx`:** Arabic-Indic digits in a dialer's grid, right to left (١ at the top right), a minus key and delete. The sign-in keypad stays left to right, since codes and PINs are Western digits read left to right ([ADR 017](017-students-codes-pins-and-deletion.md)).
- **The minus key turns the sign on and off** instead of typing a character (`domain/typed-number.ts`), so what's typed is always a number, or nothing yet: a child can't type "--5". The field shows the number right to left, so a negative reads "٥-", and a minus pressed before any digit still shows, so the student sees the key worked.
- **Choice, comparison and true/false questions use buttons:** a tap marks one, and "check" sends it.
- **The question, the keypad and the check button fit on a small phone's screen** (360 × 640) without scrolling, which an end-to-end test checks.

### Feedback that encourages

- **Feedback praises the effort and the method,** never "being clever", and is honest: no "I", no pretending to be a person.
- **Texts take turns:** each situation (right on the first try, right on the second try, try again) has a few texts, chosen by the question's number (`messages/in-turn.ts`), so the next question never shows the text just shown, and tests can expect the exact one.
- **The summary** gives the questions right on the first try, out of 5, and a line of encouragement for all, most (3 or 4) or fewer.

## Consequences

- A round needs no state of its own and survives any reload; the level is as trustworthy as the attempts it's worked out from, which the server will check again.
- Reading the level means reading all of the student's attempts on the phone, which is small for the foreseeable future; an index by skill can come when it isn't.
- Rotating texts by number is predictable for a student who repeats rounds; it's still varied within a round, which is what keeps it worth reading.
- The level isn't shown to the student; whether it should be is left to testing with students.
