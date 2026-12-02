import { existsSync } from "node:fs";

import { defineConfig } from "prisma/config";

// The Prisma CLI doesn't read Next.js's .env.local, so load it here when it
// exists. In CI and on Vercel the variables come from the environment.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed.ts",
  },
  datasource: {
    // Migrations need a direct connection. On Neon that's the unpooled URL;
    // locally and in CI there's only one URL, used for both.
    url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
    // Only CI sets this, to check that the migrations match the schema.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
