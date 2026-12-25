import { describe, expect, it } from "vitest";

import { Answers, CONTENT, matched } from "@/test/stored-answers";

import { withKnownNames, withSubjectNames } from "./known-content.ts";

describe("withKnownNames", () => {
  it("leaves the names of today's content as they are", () => {
    const { all } = new Answers()
      .question("add", 1, matched("added"), matched("swapped"))
      .question("subtract", 1, {
        correct: false,
        ambiguousMisconceptionIds: ["added", "swapped"],
      });
    expect(withKnownNames(all, CONTENT)).toEqual(all);
  });

  it("gives an unknown name one number, however often it comes", () => {
    const { all } = new Answers()
      .question("gone", 1, {})
      .question("lost", 1, {})
      .question("gone", 1, {});
    expect(withKnownNames(all, CONTENT).map((a) => a.skill)).toEqual([
      "unknown skill 1",
      "unknown skill 2",
      "unknown skill 1",
    ]);
  });

  it("takes a skill as known in any unit of its subject", () => {
    const { all } = new Answers().question("add", 1, { unit: "gone" });
    expect(withKnownNames(all, CONTENT)[0]).toMatchObject({
      unit: "unknown unit 1",
      skill: "add",
    });
  });
});

describe("withSubjectNames", () => {
  it("changes nothing with one subject", () => {
    const { all } = new Answers().question("add", 1, matched("added"));
    expect(withSubjectNames(all)).toEqual(all);
    expect(withSubjectNames([])).toEqual([]);
  });
});
