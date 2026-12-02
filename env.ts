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
