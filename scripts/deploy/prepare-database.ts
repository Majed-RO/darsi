// Runs in every Vercel build, before `next build` (see vercel.json):
// 1. stops the build unless it uses its environment's database,
// 2. waits for the database to answer, since Neon stops an unused one,
// 3. applies the migrations,
// 4. on previews only, fills the preview's own database with synthetic data.
// The check comes first, so a crossed setting never changes a database.
import { spawnSync } from "node:child_process";

import {
  DEPLOYED_DATABASES,
  deploymentDatabaseProblems,
} from "./database-target.ts";
import { connectOnce, waitForDatabase } from "./wait-for-database.ts";

const vercelEnv = process.env.VERCEL_ENV;
// Both URLs are required in a deployed build. On Neon, migrations must use the
// direct (unpooled) connection: the pooler runs in transaction mode and can't
// hold the session lock that `prisma migrate deploy` takes. The fallback to
// DATABASE_URL in prisma.config.ts is only for local and CI databases.
const problems = deploymentDatabaseProblems(vercelEnv, {
  DATABASE_URL: process.env.DATABASE_URL,
  DATABASE_URL_UNPOOLED: process.env.DATABASE_URL_UNPOOLED,
});

if (problems.length > 0) {
  console.error("Stopping the build: the database settings are wrong.");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

const environment = vercelEnv as keyof typeof DEPLOYED_DATABASES;
console.log(
  `Database check passed: ${environment} build on ${DEPLOYED_DATABASES[environment]}.`,
);

// The database the migrations use; the check above made sure it's set.
const migrationUrl = process.env.DATABASE_URL_UNPOOLED!;
try {
  await waitForDatabase({ connect: () => connectOnce(migrationUrl) });
} catch (error) {
  console.error("Stopping the build: the database never answered.");
  console.error(`  - ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}

function prisma(...args: string[]) {
  const result = spawnSync("pnpm", ["exec", "prisma", ...args], {
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

prisma("migrate", "deploy");
if (environment === "preview") prisma("db", "seed");
