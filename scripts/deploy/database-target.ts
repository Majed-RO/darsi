// Production and previews use separate database projects, and their databases
// have different names, so a crossed setting shows in the connection string:
//
//   postgresql://user:password@host/darsi_preview?sslmode=require
//                                   ^^^^^^^^^^^^^ the database name
//
// This file runs with Node's built-in TypeScript support, so it keeps to
// syntax that Node can strip (no enums or namespaces).

/** The database each kind of Vercel build must use. */
export const DEPLOYED_DATABASES = {
  production: "darsi_prod",
  preview: "darsi_preview",
} as const;

/** Databases the seed script may fill: local, test workers and previews. */
const SEEDABLE = /^(darsi|darsi_preview|darsi_test_[a-z0-9_]+)$/;

/** The database name in a PostgreSQL connection string, if it has one. */
export function databaseName(url: string): string | undefined {
  try {
    const name = decodeURIComponent(new URL(url).pathname.slice(1));
    return name || undefined;
  } catch {
    return undefined;
  }
}

/**
 * What's wrong with a Vercel build's database settings: an empty list when
 * every URL points to the database its environment must use. Messages name
 * databases only, never a full URL, so no password reaches the build log.
 */
export function deploymentDatabaseProblems(
  vercelEnv: string | undefined,
  urls: Record<string, string | undefined>,
): string[] {
  if (vercelEnv !== "production" && vercelEnv !== "preview") {
    return [
      `Unknown Vercel environment "${vercelEnv ?? ""}": expected production or preview.`,
    ];
  }
  const expected = DEPLOYED_DATABASES[vercelEnv];
  return Object.entries(urls).flatMap(([variable, url]) => {
    if (!url) return [`${variable} is not set.`];
    const actual = databaseName(url) ?? "an unreadable URL";
    return actual === expected
      ? []
      : [
          `${variable} points to "${actual}", but ${vercelEnv} builds must use "${expected}".`,
        ];
  });
}

/** Whether the seed script may write synthetic data into this database. */
export function canSeed(url: string | undefined): boolean {
  const name = url ? databaseName(url) : undefined;
  return name !== undefined && SEEDABLE.test(name);
}
