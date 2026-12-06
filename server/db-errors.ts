import { Prisma } from "@/prisma/generated/client/client";

/**
 * Whether a database call failed because a row with the same unique value
 * already exists (Prisma's P2002). Use cases turn it into a result the page
 * can explain, or retry, instead of an error.
 *
 * With `index`, only a violation of that unique index counts, for a table
 * with several (a student's sign-in code, and their name within the class).
 */
export function isUniqueViolation(error: unknown, index?: string): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }
  return index === undefined || violatedIndex(error) === index;
}

/**
 * The name of the unique index a P2002 broke. Through a driver adapter
 * (Prisma 7 with `pg`), Prisma reports it in the adapter's error; the tests of
 * each caller fail if a Prisma update moves it.
 */
function violatedIndex(
  error: Prisma.PrismaClientKnownRequestError,
): string | undefined {
  const cause = (error.meta?.driverAdapterError as { cause?: unknown })?.cause;
  const constraint = (cause as { constraint?: unknown } | undefined)
    ?.constraint;
  const index = (constraint as { index?: unknown } | undefined)?.index;
  return typeof index === "string" ? index : undefined;
}
