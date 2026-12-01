# AGENTS.md — Darsi (دَرْسي)

Instructions for AI coding sessions on this repo. `CLAUDE.md` only imports this file, so edit this one.

## Detailed instructions

The project's plans and detailed instructions are kept outside this repo. If `private/plans/AGENTS.md` exists on this machine, **read it before anything else and follow it**; paths in that file are relative to `private/plans/`. If it doesn't exist, work only from this file and ask the owner before making product decisions.

## Working agreement

- **Discussion with the owner is in Arabic**, with technical terms in English where clearer. **Every file is written in English.** The product UI is Arabic, right-to-left.
- **The owner must see every code change:** edit code with the editor's edit tools, never with shell scripts, so each change appears as a diff. Files that tools write themselves (scaffolding, lockfiles, generated migrations) are reviewed in the Source Control view instead.
- **Be direct.** If an idea, scope or timeline seems unrealistic, say so and explain the cost.

## Rules that must not be broken

- **`private/` is in `.gitignore` and must never be committed or pushed.** No plans, prices, account details, contacts or business notes in this repo.
- **Commits use this repo's local git identity** (the owner's GitHub name and GitHub's no-reply email). Don't change it, and don't commit with another identity.
- **License:** the code is under **FSL-1.1-ALv2** (`LICENSE`). The content folder gets its own license file, **all rights reserved**.
- **All content is written from scratch.** No text, examples, exercises or images from official curricula or other third-party materials.
- **No real student data** in the repo, logs, screenshots, test fixtures or AI prompts.
- **AI and students:** nothing that identifies a student is ever sent to an AI; a person reviews every piece of AI-written content before students see it; students don't interact with AI at runtime.
- **AI runs cost money.** Ask the owner before running any paid AI call.
- **Team practices:** one PR per feature, conventional commits, CI (lint, typecheck, tests) on every PR, review by CodeRabbit. Technical decisions are recorded as ADRs in `docs/adr/`.
- **No AI `Co-Authored-By` trailer** in commits or squash-merge messages. AI assistance is disclosed once, in the README.

## Stack

- **App:** Next.js 16 (App Router), React 19, TypeScript strict
- **UI:** Tailwind CSS v4 + shadcn/ui
- **Data and validation:** Prisma + PostgreSQL (Neon), Zod
- **Offline:** an installable PWA with a service worker and IndexedDB
- **Testing, CI and hosting:** Vitest, Playwright, GitHub Actions, Vercel
