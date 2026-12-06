import { describe, expect, it } from "vitest";

import {
  studentSignInLink,
  teacherClassPage,
  teacherDeleteStudentPage,
  teacherStudentPage,
} from "./routes";

describe("teacher page addresses", () => {
  it("nest the student pages in their class", () => {
    expect(teacherClassPage("c1")).toBe("/teacher/classes/c1");
    expect(teacherStudentPage("c1", "s1")).toBe(
      "/teacher/classes/c1/students/s1",
    );
    expect(teacherDeleteStudentPage("c1", "s1")).toBe(
      "/teacher/classes/c1/students/s1/delete",
    );
  });

  it("escape IDs, so an ID can't change the path", () => {
    expect(teacherStudentPage("a/b", "../x")).toBe(
      "/teacher/classes/a%2Fb/students/..%2Fx",
    );
  });
});

describe("studentSignInLink", () => {
  it("puts the code after #, which browsers never send to the server", () => {
    const link = new URL(studentSignInLink("https://example.test", "48291735"));
    expect(link.pathname).toBe("/sign-in");
    expect(link.hash).toBe("#48291735");
    expect(link.search).toBe("");
  });
});
