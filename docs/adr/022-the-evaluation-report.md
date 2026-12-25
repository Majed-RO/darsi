# ADR 022: The evaluation report: a local script that reads one student's answers

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

To judge whether Darsi works, someone has to look back at how a student's practice went: which skills were mastered, whether every answer was checked and sent properly, and what followed a hint or a misconception message. The attempts hold all of it ([ADR 015](015-immutable-attempts-and-the-sync.md)), but only as rows.

Two things make this delicate. The rows are a child's answers, so a report about them is one more place where they could leak. And it's easy to read too much into them: a right answer after a message doesn't show that the message helped.

## Decision

`pnpm report` runs `scripts/report/cli.ts` on the computer of the person who runs Darsi. It isn't a page of the app, and nothing runs it automatically.

### What it may read

- **Its own database user** (`scripts/report/reader.sql`) can read a student's ID and sign-in code, and the answers. It can't read names or PINs, and can't write. The script checks this first, and refuses a user that may read another table, read more of a student, or change a row of any table, such as the app's own. It also reads in a read-only transaction.
- **The database address and the student's code are asked for in the terminal,** and not shown. They're never arguments, which stay in the shell's history. An error of the database is told by its code only, since its message can hold the address.
- **A person runs it.** It refuses to run without a terminal, or in the terminal of VS Code, an editor built on it, or a JetBrains IDE, which the editor's extensions may read. Another editor's terminal looks like any other, so keeping out of it is up to the person.

### What it saves

- **One Markdown file in `private/evaluation/`,** which Git ignores. There's no option to save elsewhere, and a link in its place is refused. An earlier report is never overwritten.
- **Counts, the content's own IDs and day numbers** ("day 3"). Never a name, a code, an ID of a student or an answer, a date or time of practice, a question or an answer.
- **Only names found in today's content.** The sync keeps an answer whose unit, skill, template, misconception or content version the server doesn't know, and these come from the phone, so one could be made to hold anything, a sign-in code included. Such an answer is counted under a name like "unknown skill 1". The cost: a unit, skill or template since removed from the content is shown that way too.
- **`--matches` shows the questions and answers** that matched a misconception, to judge whether each match is right. A question is made again from its template, so one whose template has changed since can't be shown, nor its answer; the output says so. It prints them to the terminal and writes no file, though the terminal itself may keep them until it's closed.

### How it works things out

- **Progress comes from the app's own rules** (`domain/mastery.ts`, `domain/diagnostic.ts`), never from a copy of them. Mastery over time replays the answers in order, so a skill mastered, lost and mastered again shows each step.
- **With today's content and rules.** A skill's top level isn't stored with each answer, so after a content change the report can differ from what the student saw then. It says so, and counts the answers from each content version. A mixed history isn't refused: correcting one typo already makes a new version.
- **Sessions are guessed from the answers:** 30 minutes or more without one starts a new session. Nothing records when Darsi is opened. Days are counted in Palestine time.
- **What followed a misconception is told as observed sequences:** the second try, the next question on the skill, compared at the same level or with its change of level shown, and whether the misconception matched again. The next question after a wrong answer that matched nothing, and after a right one, is counted beside it. "Next" and "again" count from the answer that matched, since two phones can answer in turns. A figure from fewer than 10 cases is marked too few to read, each by its own count, and each table says that it isn't evidence of the message's effect.

## Consequences

- The report can't show what isn't recorded: how long anything took, lessons read, a hint with no answer after it, or an answer that never reached the server. An answer sent twice under one ID leaves no trace either. The report says each of these.
- A new column of `Attempt` that the report needs must also be granted in `reader.sql`. A column that isn't granted makes the script fail, not leak.
- Deleting a student doesn't delete the reports about them, which are files on someone's computer: they're deleted by hand ([ADR 017](017-students-codes-pins-and-deletion.md)).
- It reads one student. Reporting on several would need its own rules on what may be combined.
