import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["**/*.test.ts"],
    exclude: ["**/node_modules/**", ".next/**", "private/**"],
    env: {
      // env.ts validates the environment when it's imported. Unit tests never
      // connect to a database, so this points nowhere (port 1 refuses).
      DATABASE_URL: "postgresql://unit-tests@localhost:1/unit_tests",
    },
  },
});
