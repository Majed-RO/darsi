import { describe, expect, it } from "vitest";

import { parseEnv } from "./env";

describe("parseEnv", () => {
  it("accepts valid settings", () => {
    expect(parseEnv({ NODE_ENV: "production" })).toEqual({
      NODE_ENV: "production",
    });
  });

  it("fills in defaults for settings that have one", () => {
    expect(parseEnv({})).toEqual({ NODE_ENV: "development" });
  });

  it("names each invalid setting and points to .env.example", () => {
    expect(() => parseEnv({ NODE_ENV: "staging" })).toThrow(
      /Invalid environment variables:\n {2}- NODE_ENV: .*\nSee \.env\.example\./,
    );
  });
});
