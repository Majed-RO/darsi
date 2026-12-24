# ADR 016: Mastery and the learning path: worked out from attempts, one suggestion at a time

- **Status:** Accepted
- **Date:** 2026-12-23; how the review is shown added on 2026-12-24

## Context

A unit's skills build on each other ([ADR 007](007-content-as-files.md)). The diagnostic finds where a student starts ([ADR 020](020-the-diagnostic.md)), and practice rounds adapt to them within a skill ([ADR 019](019-practice-rounds.md)). Between the two, the app must know which skills a student has mastered, and what they should do next. Several constraints apply:

- **It works offline, and on another phone,** and stores nothing but attempts ([ADR 015](015-immutable-attempts-and-the-sync.md)).
- **It can be explained** to a child, a parent or a teacher in a sentence, so it's made of rules, not a statistical model.
- **It says how sure it is.** Two questions in a diagnostic and weeks of practice aren't the same evidence.
- **It suggests, and never locks a skill.**

## Decision

The rules are two pure modules: `domain/mastery.ts` says where a student is in each skill, and `domain/learning-path.ts` says what to do next. Both take the unit, the student's attempts and, where it matters, the time.

### When a skill is mastered

- **4 of the student's last 5 answers at the skill's top level are right.** Four right answers in a row are enough: the rule doesn't wait for a fifth. A lower level's answers don't count, either way, so "mastered" never means the easy version.
- **Only a first try without a hint counts,** right or wrong. A second try, or an answer given after a hint, is left out: it neither helps nor hurts, so asking for a hint never costs a student anything.
- **It can be lost:** when newer answers no longer meet the rule, the student is practising the skill again.
- **Each attempt records its question's level,** so a change of the templates doesn't change the past. A skill that gains a harder level must be shown at that level; one that loses its hardest keeps the answers given there.
- **A skill's answers count wherever in its subject they were given,** since its ID is unique there.

### The states of a skill

| State | Means | Ends |
|---|---|---|
| `not-started` | Never practised | |
| `practising` | Practised, and none of the states below | |
| `mastered` | By practice, by the rule above | When the rule is no longer met |
| `passed` | Both of the diagnostic's questions right | At the first wrong answer in practice after it |
| `assumed` | Never tested, but a passed skill builds on it | At the first wrong answer in practice after that |

- **A passed or an assumed skill is known,** like a mastered one, so the student isn't sent through it again, but it's never called mastered.
- **Practice always prevails over the diagnostic:** a skill mastered by practice stays so whatever the diagnostic shows.
- **Right answers don't end an assumption.** Otherwise a single right answer in an assumed skill would make it "practising", and the student would be sent back to it for doing well.
- **A skill is weak** when the student is practising it, or when the diagnostic showed a wrong answer in it and it hasn't been practised.

### One suggestion at a time

The first of these that applies, with its reason:

1. **The unit's starting point,** until it's finished.
2. **Going on with the skill the student last chose to practise,** until they know it. If a weak skill is among those missing for it, what's missing comes first. A review that Darsi suggested isn't a choice, so the student goes back to the skill it was for.
3. **The next skill, counted from the furthest one they mastered** (`goOnAfter` in `domain/skill-map.ts`): the first skill ahead of it, in the unit's order, that they don't know. With none left ahead, the first weak skill behind it, then the first one behind it that wasn't tried.

**What's missing for a skill comes just before it** (`missingFor` and `stepTowards`): its prerequisites that the student doesn't know, and theirs, each once its own prerequisites are known. It makes no difference whether the student got one wrong or was never tested in it, since both leave the later skill without its base. The suggestion names the skill it's needed for, so the student sees why they're going back. What a known skill builds on isn't looked at: the student has shown they can do without it.

**A skill that nothing ahead needs waits,** weak or not, until nothing is left ahead.

For example, a student masters comparing, and ordering comes next, which needs comparing and subtracting. They got subtracting wrong in the diagnostic, so it comes first, "needed for ordering", and then ordering. A weak skill on shapes, which ordering doesn't need, doesn't hold them back.

If nothing was mastered since the diagnostic (mastery at the very moment of its last answer counts as before it), the third rule gives the diagnostic's own starting point instead (`startIn`, which both use): the earliest weak skill, wherever it is, since the student is being placed in the unit, not going through it. A test checks that they agree on random units.

**A student who opens a skill whose direct prerequisites aren't all known** is told which to start with (`startWith`), except on the skill Darsi itself suggests, and only once the unit's starting point is finished: until then nothing is known of the student, so nearly every skill would come with a warning. It's advice; the skill opens.

### What the student sees

- **On the subject's screen, each unit has one card for the suggestion,** with its reason in a sentence, above its skills. "Go on" opens the skill's questions, since the student was practising them; a next skill opens its lesson. Every skill stays a link.
- **Each skill has an icon for its state, at the start of its row:** an empty circle, a half-filled one, a check in a filled circle (mastered), a check in an outlined one (passed) and a dashed circle (assumed). They differ by shape, not only by colour. A tap on one says what it means, inside the row, with a small line saying that the skill's title opens its lesson, and "ماذا تعني الرموز؟" explains all five with the mastery rule. An assumed skill says it can be skipped for now, never that it's known.
- **The number of mastered skills is shown once there is one.** It counts neither passed nor assumed skills, and there's no percentage or total, which would turn what's left into a score.
- **A round that makes a skill mastered says so,** in place of the summary's usual line, with the next step under it ([ADR 019](019-practice-rounds.md)). It's worked out from the answers saved when the round ends, another tab's included: the answer that first met the rule is one of the round's, and the skill wasn't mastered when the round began (`masteredByRound`). That answer belongs to one round only, so two tabs never both say it. If they can't be read, the summary is the usual one. Losing it is never announced, except at the end of a review (below): the icon and the next step follow the answers.
- **The earlier skill to start with** is a note above the lesson, with a link to it. It isn't shown on a lesson opened from a suggested review, which already leads back.

### A review a week later

- **7 days after a skill was mastered or passed,** if it still is, a review of 2 questions at its top level is due (`reviewDue`), once each time it's mastered. Its answers are ordinary practice attempts of the kind `review`, so the rules above decide what they change.
- **A question of it is done once it's answered at that level,** right or wrong, with a hint or not. The review is for practising the skill again; its answers say whether the skill is still mastered. An answer given before the review was due doesn't count toward it: an offline phone may still show an older review of a skill that was since lost and mastered again.
- **One is due at a time in each unit,** the oldest first, as each unit has its own next step: a student who passed six skills in one diagnostic is shown one review, not six at once. The next is due as soon as it's done, on the same day too; nothing spaces them out. A daily limit was considered, so that six reviews wouldn't come in a row, and refused: a student with an exam tomorrow would be made to wait. The student decides when to stop.
- **It's offered as a small line under the unit's card,** which opens it, and at the end of another review. It says how many of its questions are left, and never warns: one left undone waits.
- **It's a round like any other** ([ADR 019](019-practice-rounds.md)), at the address `…/<skill>/review`: hints, a second try and worked solutions, but every question stays at the top level, and no other skill is suggested between them. Opened when it isn't due, the address shows the subject.
- **It ends without a score** (`reviewResult`): praise when every question was right on the first try without a hint, one answered before the student left and came back included, a neutral line when the skill is still known, and otherwise the new state, with practice offered instead of another review. This is the one place where losing a state is said: the student has just answered, and would see the icon change without a word.
- **Days are counted by the phone's clock,** from the times of the attempts.

## Consequences

- Nothing new is stored or synced, and a change of the rules applies to every student's past at once. The server can work out the same states for a teacher's page from the same modules.
- A student who answers well needs at least 8 questions to master a skill with 3 levels: 2 at each lower level to move up, then 4.
- **A student who always asks for a hint never masters a skill, and never loses one either,** even when the answers after the hints are wrong. A passed or an assumed skill is different: any wrong answer ends it, with a hint or not, since two questions were weak evidence to begin with.
- Other rules for the next skill were tried on simulated students. Counting from the furthest skill known, the ones the diagnostic passed included, jumps over the skill that the one just mastered opened. Taking every weak skill before any new one can teach multiplying before subtracting, only because the diagnostic tested multiplying. Going back for every weak skill behind sends students to skills that nothing ahead needs yet, about once for every two students. Going back only for a weak skill, not an untested one, suggests some skills before their base or passes over them.
- A student who chooses to master a skill far ahead is taken on from there, and the skills between are suggested when one ahead needs them, or at the end.
- A skill that nothing tested builds on may never be tested or assumed. It's suggested when a skill ahead needs it, or once nothing is left ahead, so every skill is reached in the end.
- A phone whose clock is wrong gets its reviews early or late. Nothing else depends on the time of day, only on the order of the answers.
