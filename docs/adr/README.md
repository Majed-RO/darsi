# Architecture Decision Records

Each significant technical decision is recorded here, in the pull request that first implements it ([ADR 001](001-record-architecture-decisions.md)). Accepted ADRs are never edited, except to mark them superseded.

| ADR | Decision | Status |
|---|---|---|
| [001](001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [002](002-modular-monolith-with-a-pure-domain-layer.md) | A modular monolith with a pure domain layer | Accepted |
| [003](003-postgresql-on-neon-with-prisma.md) | PostgreSQL on Neon, with Prisma | Accepted |
| [004](004-clerk-for-teachers-with-an-allowlist.md) | Clerk for teacher sign-in, with an email allowlist in the app | Accepted |
| [005](005-student-sign-in.md) | Student sign-in with a personal code and a PIN the student chooses | Accepted |
| [006](006-tenant-isolation-by-app-level-scoping.md) | Tenant isolation by app-level scoping, proven by isolation tests | Accepted |
| [007](007-content-as-files.md) | Content as files, checked and compiled at build time | Accepted |
| [010](010-arabic-right-to-left-first.md) | Arabic, right to left first, with all UI text in one file | Accepted |
| [011](011-digits-and-negative-numbers.md) | Digits and negative numbers | Accepted; for codes and PINs, superseded by 017 |
| [012](012-license.md) | License the code under FSL-1.1-ALv2 | Accepted |
| [013](013-limited-offline.md) | Limited offline: the service worker and the phone-side store | Accepted; for changes made in another tab, superseded by 005 |
| [014](014-classes-and-subjects.md) | A class is a group of children; subjects point to content | Accepted |
| [015](015-immutable-attempts-and-the-sync.md) | Immutable attempts, the sync and the server's re-check | Accepted |
| [016](016-mastery-and-the-learning-path.md) | Mastery and the learning path: worked out from attempts, one suggestion at a time | Accepted |
| [017](017-students-codes-pins-and-deletion.md) | Students: personal sign-in codes, temporary PINs and complete deletion | Accepted |
| [018](018-the-practice-app.md) | The practice app: the student's subjects, screens in one page, and lessons inside it | Accepted |
| [019](019-practice-rounds.md) | Practice rounds: levels worked out from attempts, a second try, and Darsi's answer keypad | Accepted |
| [020](020-the-diagnostic.md) | The diagnostic: a few questions that find where a student starts in a unit | Accepted |
| [021](021-the-app-lock.md) | The app lock: the student's PIN on every opening, checked on the phone | Accepted |
| [022](022-the-evaluation-report.md) | The evaluation report: a local script that reads one student's answers | Accepted |

Numbers are reserved in advance for decisions that are already known, so the list has gaps until the pull requests that implement them are merged.

## Template

```markdown
# ADR NNN: <decision, as a short phrase>

- **Status:** Proposed | Accepted | Superseded by ADR-NNN
- **Date:** YYYY-MM-DD

## Context

What problem or force makes a decision necessary, and what constraints apply.

## Decision

What was decided, stated plainly.

## Consequences

What becomes easier and what becomes harder, including the trade-offs accepted.
```
