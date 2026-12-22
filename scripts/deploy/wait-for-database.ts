// Neon stops a database nobody uses, and starts it again at the next
// connection. That can take longer than Prisma waits for a connection, which
// then fails the build (P1001), so the build first waits for an answer.
import { setTimeout as sleep } from "node:timers/promises";

import { Client, DatabaseError } from "pg";

/** How long one try to connect may take. */
const CONNECT_TIMEOUT_MS = 10_000;
/** The rest between two tries. */
const PAUSE_MS = 3_000;
/** No new try starts after this long: about a minute in all. */
const GIVE_UP_AFTER_MS = 50_000;

/** PostgreSQL's "cannot connect now": it's starting up or shutting down. */
const CANNOT_CONNECT_NOW = "57P03";

type Waiting = {
  /** Connects once and leaves; it throws when it can't. */
  connect: () => Promise<void>;
  pause?: () => Promise<unknown>;
  now?: () => number;
  log?: (message: string) => void;
};

/**
 * Waits until the database answers. Any answer will do, even a refusal such
 * as a wrong password: waiting won't change it, and the migration that comes
 * next reports it. Throws the last error if nothing ever answers.
 */
export async function waitForDatabase({
  connect,
  pause = () => sleep(PAUSE_MS),
  now = Date.now,
  log = console.log,
}: Waiting): Promise<void> {
  const start = now();
  for (let attempt = 1; ; attempt++) {
    try {
      await connect();
      return;
    } catch (error) {
      if (answered(error)) return;
      if (now() - start >= GIVE_UP_AFTER_MS) throw error;
      log(`The database didn't answer (try ${attempt}). Trying again.`);
      await pause();
    }
  }
}

/** Whether an error came from the database itself, once it's running. */
function answered(error: unknown): boolean {
  return error instanceof DatabaseError && error.code !== CANNOT_CONNECT_NOW;
}

/** Connects to a database once, and leaves. */
export async function connectOnce(url: string): Promise<void> {
  const client = new Client({
    connectionString: url,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
  });
  // A connection that drops later also emits an error, which would stop the
  // process if nothing listened.
  client.on("error", () => {});
  try {
    await client.connect();
  } finally {
    await client.end().catch(() => {});
  }
}
