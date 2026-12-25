import { describe, expect, it } from "vitest";

import { Answers, matched, RIGHT, WRONG } from "@/test/stored-answers";

import { misconceptionsOf } from "./matches.ts";

const HINTED = { correct: true, hintsBefore: 1 };
const ADDED = matched("added");

describe("misconceptionsOf", () => {
  it("tells what came after each match", () => {
    const { all } = new Answers()
      .question("add", 1, ADDED, RIGHT)
      // Another skill's question isn't the next one, but can match again.
      .question("subtract", 1, ADDED, ADDED)
      .question("add", 1, RIGHT)
      .question("add", 2, WRONG, ADDED);
    expect(misconceptionsOf(all).matches).toEqual([
      {
        misconception: "added",
        skill: "add",
        level: 1,
        day: 1,
        secondTry: "right",
        next: { level: "same", outcome: "clean" },
        again: 2,
      },
      {
        misconception: "added",
        skill: "subtract",
        level: 1,
        day: 1,
        secondTry: "same",
        again: 1,
      },
      // Matched on the second try: there's no third.
      { misconception: "added", skill: "add", level: 2, day: 1, again: 0 },
    ]);
  });

  it.each([
    ["right", [RIGHT]],
    ["right-after-hint", [HINTED]],
    ["same", [ADDED]],
    ["wrong", [WRONG]],
    ["wrong", [matched("swapped")]],
    ["none", []],
  ])("calls the second try %s", (secondTry, second) => {
    const { all } = new Answers().question("add", 1, ADDED, ...second);
    expect(misconceptionsOf(all).matches[0]).toMatchObject({ secondTry });
  });

  it("follows the answer that matched, not the question's first try", () => {
    const [first, second, before, after] = new Answers()
      .question("add", 1, WRONG, ADDED)
      .question("add", 1, ADDED)
      .question("add", 2, ADDED).all;
    // Another phone's question, answered between the two tries.
    const { matches, after: rows } = misconceptionsOf([
      first!,
      before!,
      second!,
      after!,
    ]);
    expect(matches[0]).toEqual({
      misconception: "added",
      skill: "add",
      level: 1,
      day: 1,
      next: { level: "higher", outcome: "unfinished" },
      again: 1,
    });
    expect(rows[0]).toMatchObject({
      after: "matched",
      questions: 3,
      next: { same: { questions: 0 }, higher: { questions: 2 } },
    });
  });

  it("tells no second try when the first one is missing", () => {
    const [, second] = new Answers().question("add", 1, WRONG, ADDED).all;
    expect(misconceptionsOf([second!]).matches[0]).not.toHaveProperty(
      "secondTry",
    );
  });

  it("counts each misconception, the diagnostic's answers apart", () => {
    const { all } = new Answers()
      .diagnose("add", ADDED, matched("swapped"))
      .question("add", 1, ADDED, RIGHT)
      .question("add", 1, ADDED)
      .question("add", 1, RIGHT);
    expect(misconceptionsOf(all).rows).toEqual([
      {
        misconception: "added",
        questions: 2,
        diagnostic: 1,
        secondTry: { given: 1, right: 1 },
        next: { questions: 2, clean: 1 },
        again: 1,
      },
      {
        misconception: "swapped",
        questions: 0,
        diagnostic: 1,
        secondTry: { given: 0, right: 0 },
        next: { questions: 0, clean: 0 },
        again: 0,
      },
    ]);
  });

  it("compares the next question after each kind of answer, by its level", () => {
    const both = {
      correct: false,
      ambiguousMisconceptionIds: ["swapped", "added"],
    };
    const { all } = new Answers()
      .question("add", 1, ADDED, RIGHT)
      .question("add", 1, WRONG, RIGHT)
      .question("add", 1, both, RIGHT)
      .question("add", 1, RIGHT)
      .question("add", 2, WRONG, WRONG)
      // After a hint: neither a mistake nor an answer without help.
      .question("add", 1, HINTED)
      .question("add", 1, RIGHT);
    const { after, ambiguous } = misconceptionsOf(all);
    const none = { questions: 0, clean: 0 };
    expect(after).toEqual([
      {
        after: "matched",
        questions: 1,
        next: { same: { questions: 1, clean: 0 }, higher: none, lower: none },
      },
      {
        after: "ambiguous",
        questions: 1,
        next: { same: { questions: 1, clean: 1 }, higher: none, lower: none },
      },
      {
        after: "unmatched",
        questions: 2,
        next: {
          same: { questions: 1, clean: 0 },
          higher: none,
          lower: { questions: 1, clean: 0 },
        },
      },
      {
        after: "right",
        questions: 2,
        next: { same: none, higher: { questions: 1, clean: 0 }, lower: none },
      },
    ]);
    expect(ambiguous).toEqual([
      { misconceptions: ["added", "swapped"], answers: 1 },
    ]);
  });
});
