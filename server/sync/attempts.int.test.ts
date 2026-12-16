import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { Attempt } from "@/domain/attempt";
import { MAX_SEED } from "@/domain/rng";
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

import { receiveAttempts } from "./attempts";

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
