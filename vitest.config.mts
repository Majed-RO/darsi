import { fileURLToPath } from "node:url";

import { configDefaults, defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("./", import.meta.url));
const exclude = [...configDefaults.exclude, ".next/**", "private/**"];
// The content root whose item template tests `pnpm test:content` runs (ADR
// 007): the real content in its own repo's CI. `pnpm test` already runs the
// sample's, since they're unit tests like any other.
const contentDir = process.env.CONTENT_DIR?.trim() || "content-sample";

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: root },
      // What `pnpm content:build --test` writes from the sample (ADR 007):
      // the tests' own copy, apart from the app's `.content/`.
      { find: /^@content\//, replacement: `${root}.content-test/` },
      // See test/stubs/server-only.ts.
      { find: "server-only", replacement: `${root}test/stubs/server-only.ts` },
    ],
  },
  test: {
    // env.ts validates the environment when it's imported. Tests never
    // contact Clerk (a teacher is passed in directly), so these are
    // placeholders in Clerk's key formats, and teachers use example.com.
    env: {
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_placeholder",
      CLERK_SECRET_KEY: "sk_test_placeholder",
      TEACHER_EMAILS: "teacher@example.com",
    },
    coverage: {
      provider: "v8",
      // Code files only: a folder's other files (a tsconfig.json, a build
      // cache) can't be parsed for coverage.
      include: [
        "{app,client,domain,messages,server,ui,scripts}/**/*.{ts,tsx}",
        "env.ts",
      ],
      exclude: ["**/*.test.ts"],
      // Only the pure rules have an enforced threshold; the rest is reported.
      thresholds: {
        "domain/**": { lines: 90, branches: 90, functions: 90, statements: 90 },
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["**/*.test.ts"],
          exclude: [...exclude, "**/*.int.test.ts"],
          env: {
            // env.ts validates the environment when it's imported. Unit tests
            // never connect to a database, so this points nowhere (port 1).
            DATABASE_URL: "postgresql://unit-tests@localhost:1/unit_tests",
          },
        },
      },
      {
        extends: true,
        test: {
          name: "content",
          include: [`${contentDir}/**/*.test.ts`],
          exclude: configDefaults.exclude,
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["**/*.int.test.ts"],
          exclude,
          globalSetup: ["test/db/global-setup.ts"],
          setupFiles: ["test/db/worker-setup.ts"],
        },
      },
    ],
  },
});
