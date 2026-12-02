// Fills a database with synthetic data, written from scratch, for local
// development, CI and PR previews. It refuses every other database, so it can
// never write into production.
import { canSeed } from "../scripts/deploy/database-target.ts";

if (!canSeed(process.env.DATABASE_URL)) {
  console.error(
    "Refusing to seed: DATABASE_URL isn't a local, test or preview database.",
  );
  process.exit(1);
}

// Tables arrive with the features that need them, and their seed data with
// them.
console.log("Nothing to seed yet.");
