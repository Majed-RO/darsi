// Where integration tests keep their databases. They run against a local
// PostgreSQL (Docker on a developer's machine, a service container in CI) and
// create and drop databases there, so they refuse any other server.

/** The server's maintenance connection, used to create and drop databases. */
export const adminUrl =
  process.env.TEST_DATABASE_URL ?? "postgresql://darsi@localhost:5432/darsi";

/** Migrated once per run; every worker's database is a copy of it. */
export const TEMPLATE = "darsi_test_template";

/** Each Vitest worker gets its own database, so test files run in parallel. */
export function workerDatabase(): string {
  return `darsi_test_${process.env.VITEST_POOL_ID ?? "1"}`;
}

export function databaseUrl(name: string): string {
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  return url.toString();
}

export function assertLocalServer(): void {
  const { hostname } = new URL(adminUrl);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    throw new Error(
      `Integration tests create and drop databases, so they only run against a local server, not "${hostname}".`,
    );
  }
}
