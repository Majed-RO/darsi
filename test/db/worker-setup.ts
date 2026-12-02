// Runs in each Vitest worker before every integration test file: points the
// app's database client at the worker's own database (copied from the
// template on first use), and empties every table before each test.
import { Client } from "pg";
import { afterAll, beforeEach } from "vitest";

import { adminUrl, databaseUrl, TEMPLATE, workerDatabase } from "./database.ts";

const name = workerDatabase();
const url = databaseUrl(name);

// Set before the test file is imported, so server/db.ts connects here.
process.env.DATABASE_URL = url;

async function createFromTemplate(): Promise<void> {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    const existing = await admin.query(
      "select 1 from pg_database where datname = $1",
      [name],
    );
    if (existing.rowCount) return;
    for (let attempt = 1; ; attempt++) {
      try {
        await admin.query(`create database "${name}" template "${TEMPLATE}"`);
        return;
      } catch (error) {
        // PostgreSQL refuses to copy a template while another worker copies
        // it (55006, object in use), so wait a little and try again.
        const code = (error as { code?: string }).code;
        if (code !== "55006" || attempt === 20) throw error;
        await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
      }
    }
  } finally {
    await admin.end();
  }
}

await createFromTemplate();

const client = new Client({ connectionString: url });
await client.connect();

beforeEach(async () => {
  const { rows } = await client.query<{ tablename: string }>(
    "select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'",
  );
  if (rows.length === 0) return;
  const tables = rows.map(({ tablename }) => `"${tablename}"`).join(", ");
  await client.query(`truncate ${tables} restart identity cascade`);
});

afterAll(async () => {
  await client.end();
});
