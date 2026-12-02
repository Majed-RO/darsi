// Runs once before the integration tests: drops what an earlier run left
// behind, creates the template database and applies the migrations to it.
import { spawnSync } from "node:child_process";

import { Client } from "pg";

import {
  adminUrl,
  assertLocalServer,
  databaseUrl,
  TEMPLATE,
} from "./database.ts";

async function dropTestDatabases(): Promise<void> {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    const { rows } = await admin.query<{ datname: string }>(
      "select datname from pg_database where datname like 'darsi\\_test\\_%'",
    );
    for (const { datname } of rows) {
      await admin.query(`drop database "${datname}" with (force)`);
    }
  } finally {
    await admin.end();
  }
}

export default async function setup(): Promise<() => Promise<void>> {
  assertLocalServer();
  await dropTestDatabases();

  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${TEMPLATE}"`);
  await admin.end();

  const templateUrl = databaseUrl(TEMPLATE);
  const migrate = spawnSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    env: {
      ...process.env,
      DATABASE_URL: templateUrl,
      DATABASE_URL_UNPOOLED: templateUrl,
    },
    encoding: "utf8",
  });
  if (migrate.status !== 0) {
    throw new Error(
      `Migrating the test template database failed:\n${migrate.stdout}${migrate.stderr}`,
    );
  }

  return dropTestDatabases;
}
