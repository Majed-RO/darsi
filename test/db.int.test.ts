import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db";

// The tests in a file run in order, so the last two show that the rows one
// test writes are gone when the next test starts.
describe("the integration test database", () => {
  beforeAll(async () => {
    await db.$executeRaw`create table if not exists probe (id integer)`;
  });

  it("is this worker's own database", async () => {
    const [row] = await db.$queryRaw<
      { name: string }[]
    >`select current_database() as name`;
    expect(row?.name).toMatch(/^darsi_test_\d+$/);
  });

  it("keeps the rows a test writes while that test runs", async () => {
    await db.$executeRaw`insert into probe values (1)`;
    const [row] = await db.$queryRaw<
      { count: bigint }[]
    >`select count(*) from probe`;
    expect(row?.count).toBe(1n);
  });

  it("starts each test with empty tables", async () => {
    const [row] = await db.$queryRaw<
      { count: bigint }[]
    >`select count(*) from probe`;
    expect(row?.count).toBe(0n);
  });
});
