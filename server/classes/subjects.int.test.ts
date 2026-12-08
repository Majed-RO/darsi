import { describe, expect, it } from "vitest";

import { db } from "@/server/db";
import { makeClass, makeSubject, makeWorkspace } from "@/test/factories";

import { addSubject } from "./subjects";

// The sample content's math, grade 7.
const math7 = {
  contentCurriculum: "palestine",
  contentSubject: "math",
  contentGrade: 7,
};

describe("addSubject", () => {
  it("adds the subject to the class, taught by the teacher", async () => {
    const teacher = await makeWorkspace();
    const found = await makeClass(teacher);

    const result = await addSubject(teacher, found.id, math7);

    expect(result).toEqual({ ok: true, id: expect.any(String) });
    expect(await db.subject.findFirstOrThrow()).toMatchObject({
      classId: found.id,
      teacherId: teacher.userId,
      contentCurriculum: "palestine",
      contentSubject: "math",
      contentGrade: 7,
      position: 0,
    });
  });

  it("puts a new subject after the class's other subjects", async () => {
    const teacher = await makeWorkspace();
    const found = await makeClass(teacher);
    await makeSubject(teacher, found.id, { contentSubject: "science" });

    await addSubject(teacher, found.id, math7);

    const added = await db.subject.findFirstOrThrow({
      where: { contentSubject: "math" },
    });
    expect(added.position).toBe(1);
  });

  it("refuses a subject the class already has", async () => {
    const teacher = await makeWorkspace();
    const found = await makeClass(teacher);
    await addSubject(teacher, found.id, math7);

    expect(await addSubject(teacher, found.id, math7)).toEqual({
      ok: false,
      reason: "already-added",
    });
    expect(await db.subject.count()).toBe(1);
  });

  it.each([
    {
      case: "a curriculum that isn't available",
      content: { ...math7, contentCurriculum: "egypt" },
    },
    {
      case: "a subject that isn't available",
      content: { ...math7, contentSubject: "science" },
    },
    {
      case: "a grade that isn't available",
      content: { ...math7, contentGrade: 8 },
    },
  ])("refuses $case", async ({ content }) => {
    const teacher = await makeWorkspace();
    const found = await makeClass(teacher);

    expect(await addSubject(teacher, found.id, content)).toEqual({
      ok: false,
      reason: "unknown-content",
    });
    expect(await db.subject.count()).toBe(0);
  });

  it("answers class-not-found for a class that doesn't exist", async () => {
    const teacher = await makeWorkspace();

    expect(await addSubject(teacher, "no-such-class", math7)).toEqual({
      ok: false,
      reason: "class-not-found",
    });
  });
});
