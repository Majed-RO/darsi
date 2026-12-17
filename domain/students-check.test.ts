import { describe, expect, it } from "vitest";

import {
  MAX_CHECKED_STUDENTS,
  STUDENTS_CHECK_VERSION,
  studentsCheckRequestSchema,
  studentsCheckResponseSchema,
} from "./students-check.ts";

const STUDENT = { id: "ckv9x2l3m0000a1b2c3d4e5f6", code: "48291735" };

describe("studentsCheckRequestSchema", () => {
  it("reads students as their ID with their sign-in code", () => {
    expect(
      studentsCheckRequestSchema.safeParse({
        version: STUDENTS_CHECK_VERSION,
        students: [STUDENT],
      }).success,
    ).toBe(true);
  });

  it("refuses anything else about a student, such as a name", () => {
    expect(
      studentsCheckRequestSchema.safeParse({
        version: STUDENTS_CHECK_VERSION,
        students: [{ ...STUDENT, displayName: "أحمد" }],
      }).success,
    ).toBe(false);
  });

  it("refuses an ID or a code the server never makes", () => {
    const refused = [
      { ...STUDENT, id: "" },
      { ...STUDENT, id: "Not-An-Id" },
      { ...STUDENT, id: "a".repeat(65) },
      { ...STUDENT, code: "4829173" },
      { ...STUDENT, code: "4829 1735" },
      { ...STUDENT, code: "٤٨٢٩١٧٣٥" },
    ];
    for (const student of refused) {
      expect(
        studentsCheckRequestSchema.safeParse({
          version: STUDENTS_CHECK_VERSION,
          students: [student],
        }).success,
      ).toBe(false);
    }
  });

  it("refuses more students than one request asks about", () => {
    expect(
      studentsCheckRequestSchema.safeParse({
        version: STUDENTS_CHECK_VERSION,
        students: Array.from(
          { length: MAX_CHECKED_STUDENTS + 1 },
          () => STUDENT,
        ),
      }).success,
    ).toBe(false);
  });
});

describe("studentsCheckResponseSchema", () => {
  it("reads IDs only", () => {
    expect(
      studentsCheckResponseSchema.safeParse({
        version: STUDENTS_CHECK_VERSION,
        existing: [STUDENT.id],
      }).success,
    ).toBe(true);
    expect(
      studentsCheckResponseSchema.safeParse({
        version: STUDENTS_CHECK_VERSION,
        existing: [STUDENT],
      }).success,
    ).toBe(false);
  });
});
