import { describe, expect, it } from "vitest";

import {
  canSeed,
  databaseName,
  deploymentDatabaseProblems,
} from "./database-target.ts";

// A made-up password on a reserved test host, to prove that messages never
// repeat it.
const PASSWORD = "not-a-real-password";
const url = (database: string) =>
  `postgresql://owner:${PASSWORD}@db.example.test/${database}?sslmode=require`;

const both = (database: string) => ({
  DATABASE_URL: url(database),
  DATABASE_URL_UNPOOLED: url(database),
});

describe("databaseName", () => {
  it("reads the database name from a connection string", () => {
    expect(databaseName(url("darsi_preview"))).toBe("darsi_preview");
    expect(databaseName("postgresql://darsi@localhost:5432/darsi")).toBe(
      "darsi",
    );
  });

  it("returns nothing for a URL without a database or an unreadable one", () => {
    expect(databaseName("postgresql://darsi@localhost:5432")).toBeUndefined();
    expect(databaseName("not a url")).toBeUndefined();
  });
});

describe("deploymentDatabaseProblems", () => {
  it("accepts a production build on darsi_prod", () => {
    expect(
      deploymentDatabaseProblems("production", both("darsi_prod")),
    ).toEqual([]);
  });

  it("accepts a preview build on darsi_preview", () => {
    expect(
      deploymentDatabaseProblems("preview", both("darsi_preview")),
    ).toEqual([]);
  });

  it("refuses a preview build that points to the production database", () => {
    expect(deploymentDatabaseProblems("preview", both("darsi_prod"))).toEqual([
      'DATABASE_URL points to "darsi_prod", but preview builds must use "darsi_preview".',
      'DATABASE_URL_UNPOOLED points to "darsi_prod", but preview builds must use "darsi_preview".',
    ]);
  });

  it("refuses a production build that points to the preview database", () => {
    expect(
      deploymentDatabaseProblems("production", {
        DATABASE_URL: url("darsi_prod"),
        DATABASE_URL_UNPOOLED: url("darsi_preview"),
      }),
    ).toEqual([
      'DATABASE_URL_UNPOOLED points to "darsi_preview", but production builds must use "darsi_prod".',
    ]);
  });

  it("refuses a missing or unreadable setting", () => {
    expect(
      deploymentDatabaseProblems("production", {
        DATABASE_URL: undefined,
        DATABASE_URL_UNPOOLED: "not a url",
      }),
    ).toEqual([
      "DATABASE_URL is not set.",
      'DATABASE_URL_UNPOOLED points to "an unreadable URL", but production builds must use "darsi_prod".',
    ]);
  });

  it.each([["development"], [""], [undefined]])(
    "refuses an unknown Vercel environment (%s)",
    (vercelEnv) => {
      expect(
        deploymentDatabaseProblems(vercelEnv, both("darsi_preview")),
      ).toHaveLength(1);
    },
  );

  it("never repeats a password in its messages", () => {
    const problems = deploymentDatabaseProblems("preview", both("darsi_prod"));
    expect(problems.join("\n")).not.toContain(PASSWORD);
  });
});

describe("canSeed", () => {
  it.each([
    ["the local database", "postgresql://darsi@localhost:5432/darsi"],
    ["a test worker's database", "postgresql://darsi@localhost/darsi_test_3"],
    ["a preview database", url("darsi_preview")],
  ])("allows %s", (_, target) => {
    expect(canSeed(target)).toBe(true);
  });

  it.each([
    ["the production database", url("darsi_prod")],
    ["any other database", url("neondb")],
    ["a missing URL", undefined],
    ["an unreadable URL", "not a url"],
  ])("refuses %s", (_, target) => {
    expect(canSeed(target)).toBe(false);
  });
});
