# ADR 001: Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Darsi is built by one developer, with an AI assistant as a pair programmer. Decisions about the architecture, the data model and the tools are made along the way, and the reasons behind them are easy to lose: in a chat, in a pull request comment, or in someone's memory. Reviewers, future contributors and the developer a few months later all need to know not only what the code does, but why it was built this way and what was traded off.

## Decision

Significant technical decisions are recorded as **Architecture Decision Records** (ADRs), in the format described by Michael Nygard:

- Each ADR is a Markdown file in `docs/adr/`, named `NNN-short-title.md`.
- Each has a **Status** (Proposed, Accepted, or Superseded by ADR-NNN), a **Context**, a **Decision** and its **Consequences**.
- An ADR is added in the pull request that first implements the decision, so the decision and its code are reviewed together.
- An accepted ADR is never edited, except to mark it superseded. A change of mind is a new ADR that replaces the old one.
- [`docs/adr/README.md`](README.md) lists every ADR and holds the template.

A decision deserves an ADR when it shapes the code in a way that is costly to reverse: a framework, a storage model, a security boundary, a protocol, or a rule that every later change must follow.

## Consequences

- The history of the architecture can be read in order, with the alternatives that were rejected.
- Writing an ADR takes a little time in each pull request that makes a decision.
- Reviewers can challenge a decision where it is made, instead of after it has spread through the code.
