# ADR 020: The diagnostic: a few questions that find where a student starts in a unit

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

A student who opens a unit may know half of it, or may be missing something from an earlier grade that the unit builds on. Starting everyone at the first skill bores the first student and doesn't help the second. A short diagnostic should find where to start. Several constraints apply:

- **It's short,** and it places the student: it isn't an exam, and gives no score or grade.
- **It works offline,** like practice ([ADR 013](013-limited-offline.md)), and stores nothing but attempts ([ADR 015](015-immutable-attempts-and-the-sync.md), [ADR 019](019-practice-rounds.md)).
- **It works for any unit:** the content says what to test, and the rules never name a skill.
- **A few answers are weak evidence:** students slip on what they know and guess right on what they don't, so the result can't claim much.

## Decision

The rules are in `domain/diagnostic.ts`, a pure module like the practice round's. The screen that follows them is `starting-point-screen.tsx`, in the practice app ([ADR 018](018-the-practice-app.md)).

### What it asks

- **A unit lists the core skills it tests first,** in its order, in `unit.ts` (`diagnostic: ["without-brackets", "with-brackets"]`), at most 8. The content build refuses a list that repeats a skill, names one the unit doesn't have or one of its prerequisite skills, or isn't in the unit's order ([ADR 007](007-content-as-files.md)). A unit with no list has no diagnostic.
- **Each tested skill gets two questions,** one at level 1 and one at level 2 (two at level 1 when the skill has no other), made from the skill's own item templates. A level with a typed answer uses it, since a typed answer is hard to guess. There's one try and no hint.
- **"I don't know" is an answer here,** so a student who doesn't know has no need to guess. It counts as not right and shows no misconception. Its attempt stores `didnt-know` as the answer, which only a diagnostic attempt may hold.

### What the answers mean

- **Both right:** the skill is passed. **One right:** uncertain. **None right:** start here.
- **A skill never tested, that a passed skill builds on, is assumed:** the student probably knows it. It's told apart from a passed skill, since nothing showed it.

### Which skill comes next

- **The listed skills in order, stopping early:** once a skill's answers are both wrong, the later skills that build on it, directly or not, aren't tested. A student new to the unit answers a few questions instead of failing all of them.
- **Then the prerequisites:** for each listed skill with a wrong answer, its direct prerequisites that are neither tested nor assumed, the unit's earliest first. Their own prerequisites aren't followed.
- **Never more than 8 skills,** so 16 questions at most. Once 8 have their result, nothing more is asked, even if another phone's answers or a change of the unit's list would open another.

### Where to start

- **The earliest skill with a wrong answer,** uncertain ones included.
- **With no wrong answer,** the first skill after the last one passed that the student is ready for (every prerequisite passed or assumed), or, with none after it, the unit's first such skill. Taking the unit's first such skill at once would send a student who got everything right back to an early skill merely because it wasn't tested.
- **Nowhere,** when every skill is passed or assumed.

### What the student sees

- **It's called "the starting point"** («نقطة البداية»), never a test, and it's never forced. Until its first answer, opening the subject from the first screen shows a welcome that says what's coming, with a way to the lessons instead. Coming back from a lesson doesn't show it again.
- **A card in the unit** leads to it, or back to it once it's begun, and goes away when it's finished.
- **One question after another,** each with its number but no total, since how many there are depends on the answers. Nothing says whether an answer was right.
- **The end names the skills passed,** if any, and leads to the lesson to start with. It shows no score and doesn't mention what went wrong.
- **Each answer is saved on the phone before the next question shows,** so leaving at any moment loses nothing.

### Nothing else is stored

- Where the student is in the diagnostic, its results and the start are worked out again from the saved attempts of the kind `diagnostic`, so it goes on where it stopped after a reload, and on another phone once its answers arrive. If two phones asked the same skill's questions while offline, the first two answers count, those given at the same moment going by their ID, so every phone gets the same result. A skill with one answer is never assumed: its second question is asked before any other skill's.
- The server checks each answer again as any other; "I don't know" is right for no question, so it's never flagged unless the phone claimed it was right.
- Practice levels leave the diagnostic's attempts out, as before (ADR 019).

## Consequences

- The tests go through every way an invented unit's diagnostic can go, and through random units, so the limits hold for any content, not only today's.
- **The rules prefer starting too early to too late.** One slip on a known skill makes it uncertain, and the student starts there. With simulated students who slip on 10% of the answers they know and guess 15% of those they don't, in the tests' invented unit, about 4 in 10 start at a skill they already know, 1 in 10 after the first they lack, and 2% of the skills they lack are passed by luck. Putting skills with both answers wrong before the uncertain ones was tried too: fewer start early, but more start late, on something they aren't ready for. The rates are assumptions; real answers will replace them.
- A skill that's neither tested nor needed by a tested one can be a gap that the diagnostic never sees. Practice is what finds it.
- Adding a skill to a unit's list reopens the diagnostic of students who had finished it, since nothing records that they had.
- An older server doesn't know the `didnt-know` answer: it stores it and flags it, and nothing is lost.
