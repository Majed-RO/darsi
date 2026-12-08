import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import { db } from "@/server/db";
import { makeClass, makeSubject, makeWorkspace } from "@/test/factories";

import {
  CLASS_NAME_MAX_LENGTH,
  createClass,
  getClass,
  listClasses,
} from "./classes";

describe("createClass", () => {
  it("creates the class in the teacher's workspace, with the name trimmed", async () => {
    const teacher = await makeWorkspace();

    const { id } = await createClass(teacher, {
      name: "  Grade 7 A  ",
      grade: 7,
    });

    expect(await db.class.findUniqueOrThrow({ where: { id } })).toMatchObject({
      workspaceId: teacher.workspaceId,
      name: "Grade 7 A",
      grade: 7,
    });
  });

  it.each([
    { case: "an empty name", input: { name: "   ", grade: 7 } },
    {
      case: "a name that's too long",
      input: { name: "x".repeat(CLASS_NAME_MAX_LENGTH + 1), grade: 7 },
    },
    { case: "grade 0", input: { name: "A", grade: 0 } },
    { case: "grade 13", input: { name: "A", grade: 13 } },
    { case: "a grade that isn't whole", input: { name: "A", grade: 7.5 } },
  ])("refuses $case and stores nothing", async ({ input }) => {
    const teacher = await makeWorkspace();

    await expect(createClass(teacher, input)).rejects.toThrow(ZodError);
    expect(await db.class.count()).toBe(0);
  });

  it("accepts the longest name and both ends of the grades", async () => {
    const teacher = await makeWorkspace();

    await createClass(teacher, {
      name: "x".repeat(CLASS_NAME_MAX_LENGTH),
      grade: 1,
    });
    await createClass(teacher, { name: "B", grade: 12 });

    expect(await db.class.count()).toBe(2);
  });
});

describe("listClasses", () => {
  it("lists the teacher's classes, oldest first", async () => {
    const teacher = await makeWorkspace();
    // Stored newest first, so the order can only come from the times.
    const newer = await makeClass(teacher, {
      name: "Newer",
      grade: 7,
      createdAt: new Date("2026-09-02T08:00:00Z"),
    });
    const older = await makeClass(teacher, {
      name: "Older",
      grade: 5,
      createdAt: new Date("2026-09-01T08:00:00Z"),
    });

    expect(await listClasses(teacher)).toEqual([older, newer]);
  });

  it("is empty for a new teacher", async () => {
    expect(await listClasses(await makeWorkspace())).toEqual([]);
  });
});

describe("getClass", () => {
  it("returns the class with its subjects in order, and their titles", async () => {
    const teacher = await makeWorkspace();
    const created = await makeClass(teacher, { name: "Grade 7 A", grade: 7 });
    const later = await makeSubject(teacher, created.id, {
      contentSubject: "science",
      position: 1,
    });
    const first = await makeSubject(teacher, created.id, { position: 0 });

    expect(await getClass(teacher, created.id)).toEqual({
      id: created.id,
      name: "Grade 7 A",
      grade: 7,
      subjects: [
        {
          id: first.id,
          contentCurriculum: "palestine",
          contentSubject: "math",
          contentGrade: 7,
          title: "الرياضيات",
        },
        // Content that isn't available (any more) has no title.
        {
          id: later.id,
          contentCurriculum: "palestine",
          contentSubject: "science",
          contentGrade: 7,
          title: undefined,
        },
      ],
    });
  });

  it("returns undefined for an ID that doesn't exist", async () => {
    const teacher = await makeWorkspace();
    await makeClass(teacher);

    expect(await getClass(teacher, "no-such-class")).toBeUndefined();
  });
});
