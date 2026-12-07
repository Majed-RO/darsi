// For integration tests of two requests at the same moment: one holds a
// lock in its own connection while the test checks that the other waits.
import { db } from "@/server/db";

/**
 * Waits until some query in this database is blocked on a lock. It asks
 * through `db`, where each query is its own transaction: PostgreSQL keeps
 * pg_stat_activity frozen for the rest of a transaction, so asking from
 * inside one would keep seeing its first answer.
 */
export async function untilBlockedOnLock(): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt++) {
    const [row] = await db.$queryRaw<{ waiting: number }[]>`
      select count(*)::int as waiting from pg_stat_activity
      where datname = current_database() and wait_event_type = 'Lock'`;
    if (row!.waiting > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("No query was blocked on a lock.");
}
