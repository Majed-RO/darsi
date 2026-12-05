import { Prisma } from "@/prisma/generated/client/client";

/**
 * Whether a database call failed because a row with the same unique value
 * already exists (Prisma's P2002). Use cases turn it into a result the page
 * can explain, or retry, instead of an error.
 */
export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}
