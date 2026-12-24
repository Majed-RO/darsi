import { z } from "zod";

/**
 * Every environment variable the server reads, validated once at startup
 * (see instrumentation.ts). A missing or malformed setting stops the server
 * with a clear message, instead of failing later in the middle of a request.
 *
 * Add each new variable here and to .env.example, with a placeholder value.
 */
const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  // The app's connection to PostgreSQL (pooled on Neon). Migrations use
  // DATABASE_URL_UNPOOLED instead when it's set (prisma.config.ts).
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: "must be a postgresql:// connection string",
  }),
  // Clerk, for teacher sign-in (ADR 004). Clerk reads both itself; they're
  // checked here so a missing key fails at startup.
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z
    .string()
    .regex(/^pk_(test|live)_/, "must be a Clerk publishable key (pk_…)"),
  CLERK_SECRET_KEY: z
    .string()
    .regex(/^sk_(test|live)_/, "must be a Clerk secret key (sk_…)"),
  // The teacher allowlist: comma-separated emails. Only these become teachers,
  // whoever else Clerk lets sign in (server/auth). Compared in lowercase.
  TEACHER_EMAILS: z
    .string()
    .transform((list) =>
      list
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter((email) => email !== ""),
    )
    .pipe(z.array(z.email()).min(1, "must list at least one email")),
  // The address the "contact us" page shows, to everyone. Read when the pages
  // are built. Without it, the page and its link are left out.
  CONTACT_EMAIL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.email().optional(),
  ),
  // The commit being built, which Vercel sets itself. It names the version on
  // the page about Darsi; elsewhere, only the content names it.
  VERCEL_GIT_COMMIT_SHA: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .string()
      .regex(/^[0-9a-f]{40}$/, "must be a commit's full SHA")
      .optional(),
  ),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(
      `Invalid environment variables:\n${problems}\nSee .env.example.`,
    );
  }
  return result.data;
}

export const env = parseEnv(process.env);
