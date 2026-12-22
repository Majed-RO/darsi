import { createServer } from "node:net";

import { DatabaseError } from "pg";
import { describe, expect, it } from "vitest";

import { connectOnce, waitForDatabase } from "./wait-for-database.ts";

const unreachable = new Error("connect ETIMEDOUT");

function databaseError(code: string): DatabaseError {
  const error = new DatabaseError("refused", 0, "error");
  error.code = code;
  return error;
}

/**
 * Waits for a database that fails with these errors in turn, then answers.
 * Each try takes 10 seconds on a clock of its own, so nothing really waits.
 */
async function wait(errors: Error[]) {
  let time = 0;
  let tries = 0;
  const messages: string[] = [];
  const result = await waitForDatabase({
    connect: async () => {
      time += 10_000;
      const error = errors[tries++];
      if (error) throw error;
    },
    pause: async () => {
      time += 3_000;
    },
    now: () => time,
    log: (message) => messages.push(message),
  }).then(
    () => "answered",
    (error: unknown) => error,
  );
  return { result, tries, messages, time };
}

describe("waitForDatabase", () => {
  it("goes on at once when the database answers", async () => {
    expect(await wait([])).toMatchObject({
      result: "answered",
      tries: 1,
      messages: [],
    });
  });

  it("tries again while the database can't be reached", async () => {
    const { result, tries, messages } = await wait([unreachable, unreachable]);
    expect(result).toBe("answered");
    expect(tries).toBe(3);
    expect(messages).toEqual([
      "The database didn't answer (try 1). Trying again.",
      "The database didn't answer (try 2). Trying again.",
    ]);
  });

  it("tries again while the database is starting", async () => {
    expect(await wait([databaseError("57P03")])).toMatchObject({
      result: "answered",
      tries: 2,
    });
  });

  it("doesn't wait after a refusal, which the migration reports", async () => {
    expect(await wait([databaseError("28P01")])).toMatchObject({
      result: "answered",
      tries: 1,
    });
  });

  it("gives up after about a minute, with the last error", async () => {
    const last = new Error("the last one");
    const { result, tries, time } = await wait([
      ...Array<Error>(4).fill(unreachable),
      last,
    ]);
    expect(result).toBe(last);
    expect(tries).toBe(5);
    expect(time).toBeLessThanOrEqual(65_000);
  });
});

describe("connectOnce", () => {
  it("throws when nothing listens at the address", async () => {
    // A port that was free a moment ago.
    const server = createServer().listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const { port } = server.address() as { port: number };
    await new Promise((resolve) => server.close(resolve));

    await expect(
      connectOnce(`postgresql://darsi@127.0.0.1:${port}/darsi`),
    ).rejects.toThrow("ECONNREFUSED");
  });
});
