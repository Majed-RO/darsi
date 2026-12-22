# ADR 003: PostgreSQL on Neon, with Prisma

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

Darsi's data is relational and needs strong guarantees from the database itself: unique class codes, answers that are never changed once stored, and data that belongs to exactly one teacher's workspace. The app runs on Vercel's serverless functions, and every pull request gets a preview deployment that should be tried with its own database, because many pull requests change the tables.

The production database will hold real students' data. That data must never be copied into a preview, where it would be easier to reach and kept longer than needed.

## Decision

- **PostgreSQL 18 everywhere:** Neon for production and previews, Docker on a developer's machine, and a service container in CI. Integration tests run against real PostgreSQL, not mocks.
- **Neon in Frankfurt (`eu-central-1`)**, next to Vercel's functions, which run in `fra1` (`vercel.json`).
- **Two separate Neon projects**, one for production and one for previews.
  - Neon's Vercel integration is linked to the preview project only. It creates a database branch for each Git branch's preview, copied from that project's default branch, and deletes it when the Git branch is deleted.
  - The preview project never holds real data. Each preview build fills its own branch with synthetic data from the seed script.
  - The production project has no link to previews, so no setting can make a preview copy it.
- **The databases have different names** (`darsi_prod` and `darsi_preview`), and every Vercel build checks the name in its connection strings **before migrating** (`scripts/deploy/`). A production build on any other database, or a preview build on any other database, stops. The seed script refuses every database except local, test and preview ones.
- **Prisma 7, with the `pg` driver adapter**, so the same driver runs locally, in CI and on Neon. The app connects through Neon's pooled connection string; migrations use the direct one.
- **Migrations run in the Vercel build** (`prisma migrate deploy`). Because the production database holds real data, migrations must be backward compatible: add first, and remove what's no longer used in a later pull request.

## Consequences

- A preview can't reach production data by construction, and a crossed setting stops the build instead of changing the wrong database.
- Tests, previews and production use the same database engine and version, so a constraint that works in a test works in production.
- Two Neon projects and two sets of connection strings are more to set up than one.
- Neon stops a database nobody uses, and starting it again can take longer than Prisma waits for a connection. So the build first waits for the database to answer, for about a minute at most (`scripts/deploy/wait-for-database.ts`).
- A failing migration stops the new deployment, but the current deployment keeps serving, on whatever migrations were already applied. Backward-compatible migrations are what keep that safe.
- Neon's free tier suspends idle databases, so the first request after a pause is slower.
- The Prisma client isn't committed. It's generated on every install (`postinstall`) and again at the start of every Vercel build, because Vercel reuses cached dependencies and then skips `postinstall`.
