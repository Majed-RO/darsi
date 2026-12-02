import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { env } from "@/env";
import { PrismaClient } from "@/prisma/generated/client/client";

// One client per server process. Next.js reloads modules on every change in
// development, so the client is kept on globalThis there, instead of opening
// a new connection pool on each reload.
const globalForDb = globalThis as typeof globalThis & { db?: PrismaClient };

export const db =
  globalForDb.db ??
  new PrismaClient({
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
  });

if (env.NODE_ENV !== "production") globalForDb.db = db;
