import { describe, expect, it } from "vitest";

import { parseEnv } from "./env";

// Made-up values: Clerk's key formats with nothing real after the prefix.
const valid = {
  DATABASE_URL: "postgresql://darsi@localhost:5432/darsi",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_not-a-real-key",
  CLERK_SECRET_KEY: "sk_test_not-a-real-key",
  TEACHER_EMAILS: "teacher@example.com",
};

const parsed = {
  NODE_ENV: "development",
  DATABASE_URL: valid.DATABASE_URL,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: valid.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  CLERK_SECRET_KEY: valid.CLERK_SECRET_KEY,
  TEACHER_EMAILS: ["teacher@example.com"],
};

describe("parseEnv", () => {
  it("accepts valid settings", () => {
    expect(parseEnv({ ...valid, NODE_ENV: "production" })).toEqual({
      ...parsed,
      NODE_ENV: "production",
    });
  });

  it("fills in defaults for settings that have one", () => {
    expect(parseEnv(valid)).toEqual(parsed);
  });

  it("names each invalid setting and points to .env.example", () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: "staging" })).toThrow(
      /Invalid environment variables:\n {2}- NODE_ENV: .*\nSee \.env\.example\./,
    );
  });

  it("requires a PostgreSQL connection string", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: undefined })).toThrow(
      /- DATABASE_URL: /,
    );
    expect(() =>
      parseEnv({ ...valid, DATABASE_URL: "mysql://darsi@localhost/darsi" }),
    ).toThrow(/- DATABASE_URL: must be a postgresql:\/\/ connection string/);
  });

  it("requires both Clerk keys, each of its own kind", () => {
    expect(() =>
      parseEnv({ ...valid, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: undefined }),
    ).toThrow(/- NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: /);
    expect(() =>
      parseEnv({
        ...valid,
        CLERK_SECRET_KEY: valid.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
      }),
    ).toThrow(/- CLERK_SECRET_KEY: must be a Clerk secret key/);
    expect(
      parseEnv({
        ...valid,
        NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_not-a-real-key",
        CLERK_SECRET_KEY: "sk_live_not-a-real-key",
      }),
    ).toMatchObject({ CLERK_SECRET_KEY: "sk_live_not-a-real-key" });
  });

  it("reads the teacher allowlist as trimmed, lowercase emails", () => {
    expect(
      parseEnv({
        ...valid,
        TEACHER_EMAILS: " Teacher@Example.com, second@example.com ,",
      }).TEACHER_EMAILS,
    ).toEqual(["teacher@example.com", "second@example.com"]);
  });

  it("reads the contact address, if there is one", () => {
    const contact = (value: string | undefined) =>
      parseEnv({ ...valid, CONTACT_EMAIL: value }).CONTACT_EMAIL;
    expect(contact("contact@example.com")).toBe("contact@example.com");
    expect(contact(undefined)).toBeUndefined();
    // Set, but left empty.
    expect(contact("")).toBeUndefined();
    expect(() => contact("not an address")).toThrow(/- CONTACT_EMAIL: /);
  });

  it("reads the commit being built, if there is one", () => {
    const commit = (value: string | undefined) =>
      parseEnv({ ...valid, VERCEL_GIT_COMMIT_SHA: value })
        .VERCEL_GIT_COMMIT_SHA;
    const sha = "0123456789abcdef0123456789abcdef01234567";
    expect(commit(sha)).toBe(sha);
    expect(commit(undefined)).toBeUndefined();
    // A deployment without a commit.
    expect(commit("")).toBeUndefined();
    expect(() => commit("main")).toThrow(/- VERCEL_GIT_COMMIT_SHA: /);
  });

  it("refuses an empty allowlist or one with a malformed email", () => {
    expect(() => parseEnv({ ...valid, TEACHER_EMAILS: undefined })).toThrow(
      /- TEACHER_EMAILS: /,
    );
    expect(() => parseEnv({ ...valid, TEACHER_EMAILS: " , " })).toThrow(
      /- TEACHER_EMAILS: must list at least one email/,
    );
    expect(() =>
      parseEnv({ ...valid, TEACHER_EMAILS: "teacher@example.com, nobody" }),
    ).toThrow(/- TEACHER_EMAILS\.1: /);
  });

  it("never repeats a setting's value in the error", () => {
    // A made-up password on a reserved test host, and a made-up key.
    const password = "not-a-real-password";
    const key = "xx_test_not-a-real-secret";
    expect(() =>
      parseEnv({
        ...valid,
        DATABASE_URL: `mysql://owner:${password}@db.example.test/darsi`,
        CLERK_SECRET_KEY: key,
        TEACHER_EMAILS: "private-address",
      }),
    ).toThrow(
      expect.objectContaining({
        message: expect.not.stringMatching(
          new RegExp(`${password}|${key}|private-address`),
        ),
      }),
    );
  });
});
