import { readFile } from "node:fs/promises";

import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Attempt } from "@/domain/attempt";
import { studentForSession } from "@/server/auth/student-session";
import { db } from "@/server/db";
import { receiveAttempts } from "@/server/sync/attempts";
import {
  makeAttempt,
  makeClass,
  makeStudent,
  makeStudentSession,
  makeSubject,
  makeWorkspace,
} from "@/test/factories";

import { loadContent } from "./content.ts";
import { isDatabaseAddress, readAnswers } from "./database.ts";
import { reportText } from "./markdown.ts";
import { ReportError } from "./report-error.ts";

const appUrl = process.env.DATABASE_URL!;
const readerUrl = (() => {
  const url = new URL(appUrl);
  url.username = "report_reader";
  return url.toString();
})();

const timeZone = process.env.TZ;

beforeAll(async () => {
  // Not UTC, as on the computer of whoever runs the report.
  process.env.TZ = "Asia/Hebron";
  // Users belong to the server, not to one database, so it may be there from
  // another run.
  await db.$executeRawUnsafe(`
    DO $$ BEGIN CREATE ROLE report_reader LOGIN;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  const grants = await readFile(
    new URL("./reader.sql", import.meta.url),
    "utf8",
  );
  for (const grant of grants.replace(/^--.*$/gm, "").split(";")) {
    if (grant.trim()) await db.$executeRawUnsafe(grant);
  }
});

afterAll(() => {
  if (timeZone === undefined) delete process.env.TZ;
  else process.env.TZ = timeZone;
});

const SECRET_NAME = "Zanzibar";
const SECRET_CODE = "98127634";

/** A student with a name and a code found nowhere else, and their answers. */
async function studentWith(
  ...given: Parameters<typeof makeAttempt>[1][]
): Promise<{ id: string; attempts: Attempt[] }> {
  const teacher = await makeWorkspace();
  const { id: classId } = await makeClass(teacher);
  await makeSubject(teacher, classId);
  const { id } = await makeStudent(classId, {
    displayName: SECRET_NAME,
    signInCode: SECRET_CODE,
  });
  const { token } = await makeStudentSession(id);
  const attempts = given.map((overrides) => makeAttempt(id, overrides));
  await receiveAttempts((await studentForSession(token))!, attempts);
  return { id, attempts };
}

describe("readAnswers", () => {
  it("reads one student's answers as the server keeps them", async () => {
    const answeredAt = "2026-12-23T22:30:00.123Z";
    const { attempts } = await studentWith({ answeredAt });
    const { studentId, ...attempt } = attempts[0]!;
    const before = Date.now();

    const { answers, unreadable } = await readAnswers(readerUrl, SECRET_CODE);

    expect(unreadable).toBe(0);
    expect(answers).toHaveLength(1);
    expect(answers[0]).toMatchObject({
      ...attempt,
      answeredAt,
      serverCorrect: true,
      flagged: false,
      placed: true,
    });
    expect(JSON.stringify(answers)).not.toContain(studentId);
    const received = Date.parse(answers[0]!.receivedAt);
    expect(Math.abs(received - before)).toBeLessThan(60_000);
  });

  it("leaves another student's answers out", async () => {
    const { attempts } = await studentWith({});
    const { id: classId } = await makeClass(await makeWorkspace());
    const other = await makeStudent(classId);
    const [row] = await db.attempt.findMany();
    await db.attempt.create({
      data: {
        ...row!,
        id: "00000000-0000-4000-8000-000000000001",
        studentId: other.id,
        subjectId: null,
        numbers: {},
      },
    });
    const { answers } = await readAnswers(readerUrl, SECRET_CODE);
    expect(answers.map((a) => a.id)).toEqual([attempts[0]!.id]);
  });

  it("counts a stored answer today's rules can't read", async () => {
    const { id } = await studentWith({});
    const [row] = await db.attempt.findMany();
    await db.attempt.create({
      data: {
        ...row!,
        id: "00000000-0000-4000-8000-000000000002",
        studentId: id,
        numbers: {},
        templateId: "Not An ID",
      },
    });
    const { answers, unreadable } = await readAnswers(readerUrl, SECRET_CODE);
    expect([answers.length, unreadable]).toEqual([1, 1]);
  });

  it("refuses a user that can do more, such as the app's own", async () => {
    await studentWith({});
    await expect(readAnswers(appUrl, SECRET_CODE)).rejects.toThrow(
      "may read names or PINs",
    );
  });

  it("says when no student has the code", async () => {
    await expect(readAnswers(readerUrl, "00000000")).rejects.toThrow(
      "No student has this sign-in code.",
    );
  });

  it("never puts the address in an error", async () => {
    const error: unknown = await readAnswers(
      "postgresql://someone@localhost:1/somewhere",
      SECRET_CODE,
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ReportError);
    expect(String(error)).toContain("ECONNREFUSED");
    expect(String(error)).not.toMatch(/someone|localhost|somewhere/);
  });
});

describe("the report's own database user", () => {
  it.each([
    'SELECT "displayName" FROM "Student"',
    'SELECT "pinHash" FROM "Student"',
    'SELECT * FROM "Student"',
    'SELECT "email" FROM "User"',
    'SELECT "tokenHash" FROM "StudentSession"',
    'DELETE FROM "Student"',
    'DELETE FROM "Attempt"',
    `UPDATE "Student" SET "signInCode" = '00000000'`,
    'INSERT INTO "Attempt" ("id") VALUES (gen_random_uuid())',
  ])("can't run: %s", async (statement) => {
    const client = new Client({ connectionString: readerUrl });
    await client.connect();
    try {
      // 42501: insufficient_privilege.
      await expect(client.query(statement)).rejects.toMatchObject({
        code: "42501",
      });
    } finally {
      await client.end();
    }
  });
});

describe("the saved report", () => {
  it("holds no name, code, ID or answer of the student", async () => {
    const { id, attempts } = await studentWith(
      { answer: 987654, answeredAt: "2026-12-23T08:00:00.000Z" },
      { answer: "right", seed: 1, answeredAt: "2026-12-23T08:01:00.000Z" },
    );
    const read = await readAnswers(readerUrl, SECRET_CODE);
    const content = await loadContent("content-sample");
    const text = reportText({ ...read, ...content });

    expect(text).toContain("Answers: 2 (practice 2)");
    expect(text).toContain("| `multiply` | `multiply-two` |");
    for (const secret of [
      SECRET_NAME,
      SECRET_CODE,
      "987654",
      "2026",
      id,
      ...attempts.flatMap((a) => [a.id, a.itemKey]),
    ]) {
      expect(text).not.toContain(secret);
    }
  });
});

describe("isDatabaseAddress", () => {
  it.each([
    ["postgresql://reader@db.example.test/darsi", true],
    ["postgres://reader@db.example.test/darsi", true],
    ["https://db.example.test", false],
    ["48291735", false],
    ["", false],
  ])("%s: %s", (text, expected) => {
    expect(isDatabaseAddress(text)).toBe(expected);
  });
});
