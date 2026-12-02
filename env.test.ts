import { describe, expect, it } from "vitest";

import { parseEnv } from "./env";

const DATABASE_URL = "postgresql://darsi@localhost:5432/darsi";

describe("parseEnv", () => {
  it("accepts valid settings", () => {
    expect(parseEnv({ NODE_ENV: "production", DATABASE_URL })).toEqual({
      NODE_ENV: "production",
      DATABASE_URL,
    });
  });

  it("fills in defaults for settings that have one", () => {
    expect(parseEnv({ DATABASE_URL })).toEqual({
      NODE_ENV: "development",
      DATABASE_URL,
    });
  });

  it("names each invalid setting and points to .env.example", () => {
    expect(() => parseEnv({ NODE_ENV: "staging", DATABASE_URL })).toThrow(
      /Invalid environment variables:\n {2}- NODE_ENV: .*\nSee \.env\.example\./,
    );
  });

  it("requires a PostgreSQL connection string", () => {
    expect(() => parseEnv({})).toThrow(/- DATABASE_URL: /);
    expect(() =>
      parseEnv({ DATABASE_URL: "mysql://darsi@localhost/darsi" }),
    ).toThrow(/- DATABASE_URL: must be a postgresql:\/\/ connection string/);
  });

  it("never repeats a setting's value in the error", () => {
    // A made-up password on a reserved test host.
    const password = "not-a-real-password";
    expect(() =>
      parseEnv({
        DATABASE_URL: `mysql://owner:${password}@db.example.test/darsi`,
      }),
    ).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining(password),
      }),
    );
  });
});
