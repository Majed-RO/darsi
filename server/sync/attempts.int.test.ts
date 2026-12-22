import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { DIDNT_KNOW } from "@/domain/answer";
import type { Attempt } from "@/domain/attempt";
import { MAX_ITEM_NUMBERS } from "@/domain/item";
import { MAX_SEED } from "@/domain/rng";
import { firstPullPosition, PULL_PAGE_SIZE } from "@/domain/sync";
import type { Prisma } from "@/prisma/generated/client/client";
import {
  type SignedInStudent,
  studentForSession,
} from "@/server/auth/student-session";
import { db } from "@/server/db";
import {
  makeAttempt,
  makeClass,
  makeStudent,
  makeStudentSession,
  makeSubject,
  makeWorkspace,
} from "@/test/factories";

import { pullAttempts, receiveAttempts } from "./attempts";

/** A student signed in on a phone, in a class with the sample's math. */
async function signedInStudent({
  withSubject = true,
}: { withSubject?: boolean } = {}): Promise<{
  student: SignedInStudent;
  subjectId?: string;
}> {
  const teacher = await makeWorkspace();
  const { id: classId } = await makeClass(teacher);
  const subject = withSubject ? await makeSubject(teacher, classId) : undefined;
  const { id } = await makeStudent(classId);
  const { token } = await makeStudentSession(id);
  const student = await studentForSession(token);
  if (!student) throw new Error("The test student isn't signed in");
  return { student, subjectId: subject?.id };
}

const storedRow = (id: string) =>
  db.attempt.findUniqueOrThrow({ where: { id } });

describe("receiveAttempts", () => {
  it("stores an answer once, however often it's sent", async () => {
    const { student } = await signedInStudent();
    const attempt = makeAttempt(student.studentId);

    for (let i = 0; i < 2; i++) {
      expect(await receiveAttempts(student, [attempt])).toEqual({
        ok: true,
        stored: [attempt.id],
      });
    }
    expect(await db.attempt.count()).toBe(1);
  });

  it("stores each answer once when two syncs send them at the same moment", async () => {
    const { student } = await signedInStudent();
    const batch = [
      makeAttempt(student.studentId),
      makeAttempt(student.studentId),
    ];
    const ids = batch.map((attempt) => attempt.id).sort();

    const results = await Promise.all([
      receiveAttempts(student, batch),
      receiveAttempts(student, batch),
    ]);

    for (const result of results) {
      expect(result.ok && [...result.stored].sort()).toEqual(ids);
    }
    expect(await db.attempt.count()).toBe(2);
  });

  it("keeps everything the phone recorded, with the server's own verdict", async () => {
    const { student, subjectId } = await signedInStudent();
    const attempt = makeAttempt(student.studentId, {
      seed: MAX_SEED,
      answeredAt: "2026-12-16T18:00:00.000Z",
    });
    const before = Date.now();

    await receiveAttempts(student, [attempt]);

    const row = await storedRow(attempt.id);
    expect(row).toMatchObject({
      studentId: student.studentId,
      subjectId,
      kind: attempt.kind,
      contentCurriculum: attempt.curriculum,
      contentSubject: attempt.subject,
      contentGrade: attempt.grade,
      unit: attempt.unit,
      contentVersion: attempt.contentVersion,
      skill: attempt.skill,
      templateId: attempt.templateId,
      templateVersion: attempt.templateVersion,
      level: attempt.level,
      seed: BigInt(MAX_SEED),
      numbers: attempt.numbers,
      itemKey: attempt.itemKey,
      tryNumber: 1,
      hintsBefore: 0,
      answer: attempt.answer,
      deviceCorrect: true,
      serverCorrect: true,
      misconceptionId: null,
      ambiguousMisconceptionIds: [],
      flagged: false,
      answeredAt: new Date("2026-12-16T18:00:00.000Z"),
    });
    // Received by the server's clock, whatever the phone's said.
    expect(row.receivedAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(row.receivedAt.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it("flags a verdict the server doesn't share, keeping both", async () => {
    const { student } = await signedInStudent();
    const right = makeAttempt(student.studentId);
    const wrong: Attempt = {
      ...makeAttempt(student.studentId, { answer: -1 }),
      correct: true,
    };

    await receiveAttempts(student, [right, wrong]);

    expect(await storedRow(right.id)).toMatchObject({
      deviceCorrect: true,
      serverCorrect: true,
      flagged: false,
    });
    expect(await storedRow(wrong.id)).toMatchObject({
      deviceCorrect: true,
      serverCorrect: false,
      flagged: true,
    });
  });

  it("stores that a student didn't know, as wrong and not flagged", async () => {
    const { student } = await signedInStudent();
    const attempt: Attempt = {
      ...makeAttempt(student.studentId),
      kind: "diagnostic",
      answer: DIDNT_KNOW,
      correct: false,
    };

    expect(await receiveAttempts(student, [attempt])).toEqual({
      ok: true,
      stored: [attempt.id],
    });
    expect(await storedRow(attempt.id)).toMatchObject({
      kind: "diagnostic",
      answer: DIDNT_KNOW,
      deviceCorrect: false,
      serverCorrect: false,
      misconceptionId: null,
      flagged: false,
    });
    // It comes back to the student's phones like any answer.
    const { pulled } = await pullAttempts(student, null);
    expect(pulled.map((answer) => answer.attempt)).toEqual([attempt]);
  });

  it("stores an answer it can't check, flagged, with no verdict of its own", async () => {
    const { student } = await signedInStudent();
    const attempt = {
      ...makeAttempt(student.studentId),
      templateVersion: 99,
    };

    expect(await receiveAttempts(student, [attempt])).toEqual({
      ok: true,
      stored: [attempt.id],
    });
    expect(await storedRow(attempt.id)).toMatchObject({
      serverCorrect: null,
      flagged: true,
    });
  });

  it("stores an answer outside the class's subjects, flagged, with no subject", async () => {
    const { student } = await signedInStudent({ withSubject: false });
    const attempt = makeAttempt(student.studentId);

    await receiveAttempts(student, [attempt]);

    expect(await storedRow(attempt.id)).toMatchObject({
      subjectId: null,
      serverCorrect: true,
      flagged: true,
    });
  });

  it("answers a batch of no answers without storing anything", async () => {
    const { student } = await signedInStudent();
    expect(await receiveAttempts(student, [])).toEqual({
      ok: true,
      stored: [],
    });
    expect(await db.attempt.count()).toBe(0);
  });

  it("refuses a batch with another student's answer, storing none of it", async () => {
    const { student } = await signedInStudent();
    const { student: other } = await signedInStudent();

    expect(
      await receiveAttempts(student, [
        makeAttempt(student.studentId),
        makeAttempt(other.studentId),
      ]),
    ).toEqual({ ok: false, reason: "other-student" });
    expect(await db.attempt.count()).toBe(0);
  });
});

describe("pullAttempts", () => {
  /**
   * Stores each answer in its own sync, a few milliseconds apart: the time
   * received is kept to the millisecond, and two syncs within one would
   * share it.
   */
  async function receiveApart(student: SignedInStudent, attempts: Attempt[]) {
    for (const attempt of attempts) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      await receiveAttempts(student, [attempt]);
    }
  }

  it("gives only the student's answers, in the order the server received them", async () => {
    const { student } = await signedInStudent();
    const first = makeAttempt(student.studentId);
    const second = makeAttempt(student.studentId);
    await receiveApart(student, [first, second]);
    const { student: other } = await signedInStudent();
    await receiveAttempts(other, [makeAttempt(other.studentId)]);

    const page = await pullAttempts(student, null);

    expect(page.pulled.map(({ attempt }) => attempt)).toEqual([first, second]);
    expect(page.more).toBe(false);
    expect(page.count).toBe(2);
    for (const { attempt, receivedAt } of page.pulled) {
      expect(receivedAt).toBe(
        (await storedRow(attempt.id)).receivedAt.toISOString(),
      );
    }
  });

  it("gives each answer as its phone recorded it, with that phone's verdict", async () => {
    const { student } = await signedInStudent();
    const doubted: Attempt = {
      ...makeAttempt(student.studentId, { answer: -1 }),
      correct: true,
    };
    await receiveAttempts(student, [doubted]);

    const { pulled } = await pullAttempts(student, null);

    expect(pulled.map(({ attempt }) => attempt)).toEqual([doubted]);
    expect(await storedRow(doubted.id)).toMatchObject({
      serverCorrect: false,
      flagged: true,
    });
  });

  it("goes on page by page, through answers received at the same moment", async () => {
    const { student } = await signedInStudent();
    // One statement stores them all, so they share the time received.
    const attempts = Array.from({ length: PULL_PAGE_SIZE + 50 }, () =>
      makeAttempt(student.studentId),
    );
    await receiveAttempts(student, attempts);

    const first = await pullAttempts(student, null);
    expect(first.pulled).toHaveLength(PULL_PAGE_SIZE);
    expect(first.more).toBe(true);
    const last = first.pulled.at(-1)!;
    const second = await pullAttempts(student, {
      receivedAt: last.receivedAt,
      id: last.attempt.id,
    });
    expect(second.pulled).toHaveLength(50);
    expect(second.more).toBe(false);

    const pulled = [...first.pulled, ...second.pulled];
    expect(new Set(pulled.map(({ receivedAt }) => receivedAt)).size).toBe(1);
    expect(pulled.map(({ attempt }) => attempt.id)).toEqual(
      attempts.map(({ id }) => id).sort(),
    );
    expect(second.count).toBe(PULL_PAGE_SIZE + 50);
  });

  it("starts after a place, or at a time with no ID, and counts every answer", async () => {
    const { student } = await signedInStudent();
    const first = makeAttempt(student.studentId);
    const second = makeAttempt(student.studentId);
    await receiveApart(student, [first, second]);
    const [a, b] = (await pullAttempts(student, null)).pulled;

    const afterFirst = await pullAttempts(student, {
      receivedAt: a!.receivedAt,
      id: first.id,
    });
    expect(afterFirst.pulled.map(({ attempt }) => attempt.id)).toEqual([
      second.id,
    ]);
    // Every answer of the student's, those before the page too.
    expect(afterFirst.count).toBe(2);

    const fromSecond = await pullAttempts(student, {
      receivedAt: b!.receivedAt,
      id: "",
    });
    expect(fromSecond.pulled.map(({ attempt }) => attempt.id)).toEqual([
      second.id,
    ]);
  });

  it("gives an answer another phone sends late after the place, though it was given days before", async () => {
    const { student } = await signedInStudent();
    const first = makeAttempt(student.studentId);
    await receiveApart(student, [first]);
    const [place] = (await pullAttempts(student, null)).pulled;
    const late = makeAttempt(student.studentId, {
      answeredAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    });
    await receiveApart(student, [late]);

    const page = await pullAttempts(student, {
      receivedAt: place!.receivedAt,
      id: first.id,
    });

    expect(page.pulled.map(({ attempt }) => attempt)).toEqual([late]);
  });

  it("counts an answer that became visible after the minutes read again, which a read from the first answer gives", async () => {
    const { student } = await signedInStudent();
    const seen = makeAttempt(student.studentId);
    await receiveAttempts(student, [seen]);
    const [newest] = (await pullAttempts(student, null)).pulled;
    // Another phone's answer, received ten minutes before the newest one the
    // phone has, whose transaction became visible only now.
    const lateId = randomUUID();
    const receivedAt = new Date(
      Date.parse(newest!.receivedAt) - 10 * 60 * 1000,
    ).toISOString();
    await db.$executeRaw`
      INSERT INTO "Attempt"
      SELECT * FROM jsonb_populate_record(NULL::"Attempt", (
        SELECT to_jsonb(a) || jsonb_build_object(
          'id', ${lateId}::text, 'receivedAt', ${receivedAt}::text)
        FROM "Attempt" a WHERE a.id = ${seen.id}::uuid))`;

    const next = await pullAttempts(
      student,
      firstPullPosition(newest!.receivedAt),
    );
    expect(next.pulled.map(({ attempt }) => attempt.id)).toEqual([seen.id]);
    // The phone has one answer from the server, and the server counts two.
    expect(next.count).toBe(2);

    const all = await pullAttempts(student, null);
    expect(all.pulled.map(({ attempt }) => attempt.id)).toEqual([
      lateId,
      seen.id,
    ]);
  });

  it("leaves out an answer the schema no longer accepts, and ends the page past it", async () => {
    const { student } = await signedInStudent();
    const kept = makeAttempt(student.studentId);
    await receiveAttempts(student, [kept]);
    const [stored] = (await pullAttempts(student, null)).pulled;
    // A copy received a second later, with more numbers than an answer may
    // record now: as if it had been stored before that bound existed.
    const unreadableId = randomUUID();
    const receivedAt = new Date(
      Date.parse(stored!.receivedAt) + 1000,
    ).toISOString();
    const numbers = JSON.stringify(
      Object.fromEntries(
        Array.from({ length: MAX_ITEM_NUMBERS + 1 }, (_, i) => [`n${i}`, i]),
      ),
    );
    await db.$executeRaw`
      INSERT INTO "Attempt"
      SELECT * FROM jsonb_populate_record(NULL::"Attempt", (
        SELECT to_jsonb(a) || jsonb_build_object(
          'id', ${unreadableId}::text, 'receivedAt', ${receivedAt}::text,
          'numbers', ${numbers}::jsonb)
        FROM "Attempt" a WHERE a.id = ${kept.id}::uuid))`;

    const page = await pullAttempts(student, null);

    expect(page.pulled.map(({ attempt }) => attempt.id)).toEqual([kept.id]);
    expect(page.next).toEqual({ receivedAt, id: unreadableId });
    expect(page.count).toBe(2);
  });

  it("ends an empty page where it started", async () => {
    const { student } = await signedInStudent();
    const place = { receivedAt: new Date().toISOString(), id: "" };

    expect((await pullAttempts(student, null)).next).toBeNull();
    expect((await pullAttempts(student, place)).next).toEqual(place);
  });
});

describe("the Attempt table", () => {
  /** A stored answer's row, to change one value at a time. */
  async function aRow(): Promise<Prisma.AttemptUncheckedCreateInput> {
    const { student } = await signedInStudent();
    const attempt = makeAttempt(student.studentId);
    await receiveAttempts(student, [attempt]);
    const { numbers, ...row } = await storedRow(attempt.id);
    return { ...row, numbers: numbers ?? {}, id: randomUUID() };
  }

  it("refuses every change to a stored answer", async () => {
    const { id } = await db.attempt.create({ data: await aRow() });

    await expect(
      db.attempt.update({ where: { id }, data: { flagged: true } }),
    ).rejects.toThrow(/never changed/);
    await expect(
      db.$executeRaw`UPDATE "Attempt" SET "answer" = '0'`,
    ).rejects.toThrow(/never changed/);
  });

  it("refuses values an answer can't have", async () => {
    const row = await aRow();
    const refused: Partial<Prisma.AttemptUncheckedCreateInput>[] = [
      { kind: "homework" },
      { contentGrade: 13 },
      { contentVersion: "not-a-version" },
      { templateVersion: 0 },
      { level: 4 },
      { seed: -1n },
      { seed: BigInt(MAX_SEED) + 1n },
      { tryNumber: 3 },
      { hintsBefore: 3 },
      // A right answer, or one attributed to a misconception, lists none it
      // matched, and a list names two or more.
      { ambiguousMisconceptionIds: ["a", "b"], deviceCorrect: true },
      {
        ambiguousMisconceptionIds: ["a", "b"],
        deviceCorrect: false,
        misconceptionId: "a",
      },
      {
        ambiguousMisconceptionIds: ["a"],
        deviceCorrect: false,
        misconceptionId: null,
      },
      // An answer the server couldn't check is flagged.
      { serverCorrect: null, flagged: false },
    ];
    for (const change of refused) {
      await expect(
        db.attempt.create({ data: { ...row, ...change, id: randomUUID() } }),
        JSON.stringify(change, (_, v) =>
          typeof v === "bigint" ? String(v) : v,
        ),
      ).rejects.toThrow();
    }
    // The same row with allowed values is stored.
    await db.attempt.create({
      data: {
        ...row,
        ambiguousMisconceptionIds: ["a", "b"],
        deviceCorrect: false,
        misconceptionId: null,
        serverCorrect: null,
        flagged: true,
      },
    });
  });

  it("receives an answer when its insert runs, not when its transaction began", async () => {
    // Without its time, so the column's default gives one.
    const row = await aRow();
    delete row.receivedAt;
    const began = await db.$transaction(async (tx) => {
      const [start] = await tx.$queryRaw<{ now: Date }[]>`SELECT now()`;
      await tx.$executeRaw`SELECT pg_sleep(1)`;
      await tx.attempt.create({ data: row });
      return start!.now;
    });

    const { receivedAt } = await storedRow(row.id!);
    expect(receivedAt.getTime() - began.getTime()).toBeGreaterThanOrEqual(900);
  });

  it("refuses an answer without its list of ambiguous misconceptions", async () => {
    const { id } = await db.attempt.create({ data: await aRow() });
    // A copy of the stored row under a new ID, with the list replaced: SQL,
    // since Prisma's types can't express a missing list.
    const copyWith = (list: string | null) => db.$executeRaw`
      INSERT INTO "Attempt"
      SELECT (jsonb_populate_record(
        NULL::"Attempt",
        to_jsonb(a) || jsonb_build_object(
          'id', gen_random_uuid(),
          'ambiguousMisconceptionIds', ${list}::jsonb
        )
      )).*
      FROM "Attempt" a WHERE a."id" = ${id}::uuid`;

    await expect(copyWith(null)).rejects.toThrow(
      /Attempt_ambiguousMisconceptionIds_check/,
    );
    await expect(copyWith("[]")).resolves.toBe(1);
  });
});
