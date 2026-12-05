// The rules the database keeps for classes and subjects, tested by writing
// rows directly, without the use cases' own checks. The grade checks are
// written by hand in the migration, because Prisma can't express them.
import { describe, expect, it } from "vitest";

import { db } from "@/server/db";
import { isUniqueViolation } from "@/server/db-errors";
import { makeClass, makeSubject, makeWorkspace } from "@/test/factories";

describe("Class", () => {
  it.each([0, 13, -1])("refuses grade %i", async (grade) => {
    const teacher = await makeWorkspace();

    await expect(makeClass(teacher, { grade })).rejects.toThrow(
      /Class_grade_check/,
    );
    expect(await db.class.count()).toBe(0);
  });

  it.each([1, 12])("accepts grade %i", async (grade) => {
    await makeClass(await makeWorkspace(), { grade });

    expect(await db.class.count()).toBe(1);
  });

  it("goes when its workspace is deleted, with its subjects", async () => {
    const teacher = await makeWorkspace();
    const found = await makeClass(teacher);
    await makeSubject(teacher, found.id);

    await db.workspace.delete({ where: { id: teacher.workspaceId } });

    expect(await db.class.count()).toBe(0);
    expect(await db.subject.count()).toBe(0);
  });
});

describe("Subject", () => {
  it.each([0, 13])("refuses content grade %i", async (contentGrade) => {
    const teacher = await makeWorkspace();
    const found = await makeClass(teacher);

    await expect(
      makeSubject(teacher, found.id, { contentGrade }),
    ).rejects.toThrow(/Subject_contentGrade_check/);
    expect(await db.subject.count()).toBe(0);
  });

  it("is unique per class and content subject", async () => {
    const teacher = await makeWorkspace();
    const found = await makeClass(teacher);
    await makeSubject(teacher, found.id);

    const error = await makeSubject(teacher, found.id).catch((e) => e);

    expect(isUniqueViolation(error)).toBe(true);
    // The same subject in another class is fine.
    await makeSubject(teacher, (await makeClass(teacher)).id);
    expect(await db.subject.count()).toBe(2);
  });

  it("keeps its teacher: a user who teaches a subject can't be deleted", async () => {
    const teacher = await makeWorkspace();
    await makeSubject(teacher, (await makeClass(teacher)).id);

    await expect(
      db.user.delete({ where: { id: teacher.userId } }),
    ).rejects.toThrow();
    expect(await db.user.count()).toBe(1);
  });
});
