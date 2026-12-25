import { describe, expect, it } from "vitest";

import { DIDNT_KNOW } from "@/domain/answer";
import { Answers, matched, RIGHT, UNIT, WRONG } from "@/test/stored-answers";

import { questionsOf, sessionsOf } from "./answers.ts";
import {
  checkingOf,
  sessionRows,
  syncOf,
  unitSummary,
  unmatchedOf,
} from "./summary.ts";

const DAY = 24 * 60 * 60 * 1000;

describe("checkingOf", () => {
  it("tells another verdict from an answer that couldn't be checked", () => {
    const { all } = new Answers()
      .question("add", 1, RIGHT)
      .question("add", 1, {
        correct: true,
        serverCorrect: false,
        flagged: true,
      })
      .question("add", 1, { correct: true, serverCorrect: null, flagged: true })
      .question("add", 1, { correct: true, flagged: true, placed: false });
    const one = [{ skill: "add", template: "two-numbers", count: 1 }];
    expect(checkingOf(all)).toEqual({
      total: 4,
      differs: one,
      unchecked: one,
      otherwiseFlagged: 1,
    });
  });
});

describe("syncOf", () => {
  /** An answer received this long after it was given. */
  const after = (ms: number) => {
    const [answer] = new Answers().question("add", 1, RIGHT).all;
    const receivedAt = new Date(Date.parse(answer!.answeredAt) + ms).toJSON();
    return syncOf([{ ...answer!, receivedAt }]);
  };

  it("calls an answer late after more than 5 minutes", () => {
    expect(after(5 * 60_000).late).toBe(0);
    expect(after(5 * 60_000 + 1).late).toBe(1);
  });

  it("counts answers from a clock that's ahead", () => {
    expect(after(-1)).toMatchObject({ fromTheFuture: 1, farFromTheFuture: 0 });
    expect(after(-61_000)).toMatchObject({
      fromTheFuture: 1,
      farFromTheFuture: 1,
    });
  });

  it("finds a try stored under two IDs, and a second try alone", () => {
    const [first, second] = new Answers().question("add", 1, WRONG, RIGHT).all;
    const again = { ...second!, id: "00000000-0000-4000-8000-999999999999" };
    expect(syncOf([first!, second!, again])).toMatchObject({
      sameTryAgain: 1,
      withoutFirstTry: 0,
    });
    expect(syncOf([second!])).toMatchObject({
      sameTryAgain: 0,
      withoutFirstTry: 1,
    });
  });
});

describe("sessionRows", () => {
  it("counts practice and hints by session", () => {
    const { all } = new Answers()
      .diagnose("add", RIGHT, WRONG)
      .question("add", 1, RIGHT)
      .question("add", 1, WRONG, { correct: true, hintsBefore: 1 })
      // The hint came before the first try, and no other after it.
      .question(
        "add",
        1,
        { correct: false, hintsBefore: 1 },
        { correct: false, hintsBefore: 1 },
      )
      .wait(DAY)
      .question("add", 1, WRONG);
    expect(sessionRows(sessionsOf(all), questionsOf(all))).toEqual([
      {
        number: 1,
        day: 1,
        diagnostic: 2,
        questions: 3,
        outcomes: { clean: 1, helped: 1, wrong: 1, unfinished: 0 },
        hinted: 2,
        firstWrong: 2,
        hintAfterWrong: 1,
      },
      {
        number: 2,
        day: 2,
        diagnostic: 0,
        questions: 1,
        outcomes: { clean: 0, helped: 0, wrong: 0, unfinished: 1 },
        hinted: 0,
        firstWrong: 1,
        hintAfterWrong: 0,
      },
    ]);
  });
});

describe("unitSummary", () => {
  const four = [RIGHT, RIGHT, RIGHT, RIGHT];
  /** Questions at the top level, one try each. */
  const practise = (made: Answers, skill: string, ...tries: object[]) =>
    tries.reduce<Answers>((all, given) => all.question(skill, 2, given), made);
  const summaryOf = (made: Answers) => unitSummary(UNIT, () => 2, made.all);

  it("shows a skill mastered, lost and mastered again, with the days", () => {
    const made = new Answers().diagnose("add", WRONG, WRONG);
    practise(made, "add", ...four).wait(DAY);
    practise(made, "add", WRONG, WRONG).wait(DAY);
    practise(made, "add", ...four);
    const [add] = summaryOf(made).skills;
    expect(add).toMatchObject({
      tested: "start-here",
      state: "mastered",
      questions: 10,
      steps: [
        { step: "mastered", day: 1 },
        { step: "lost", day: 2 },
        { step: "mastered", day: 3 },
      ],
    });
  });

  it("counts the skills tested and not passed, mastered at some point", () => {
    const made = new Answers()
      .diagnose("add", RIGHT, WRONG)
      .diagnose("subtract", WRONG, WRONG);
    practise(made, "add", ...four, WRONG, WRONG);
    expect(summaryOf(made).toLearn).toEqual({
      skills: 2,
      mastered: 1,
      stillMastered: 0,
    });
  });

  it("never counts a passed or an assumed skill as mastered", () => {
    const made = new Answers().diagnose("subtract", RIGHT, RIGHT);
    const summary = summaryOf(made);
    expect(summary.skills.map((s) => [s.id, s.tested, s.state])).toEqual([
      ["add", undefined, "assumed"],
      ["subtract", "passed", "passed"],
      ["multiply", undefined, "not-started"],
    ]);
    expect(summary.toLearn).toEqual({
      skills: 0,
      mastered: 0,
      stillMastered: 0,
    });
  });
});

describe("unmatchedOf", () => {
  it("counts wrong answers no misconception explains, by template", () => {
    const { all } = new Answers()
      .diagnose("add", { correct: false, answer: DIDNT_KNOW }, WRONG)
      .question("add", 1, matched("added"), WRONG)
      .question("add", 1, {
        correct: false,
        ambiguousMisconceptionIds: ["added", "swapped"],
      })
      .question("subtract", 1, matched("added"), RIGHT);
    expect(unmatchedOf(all)).toEqual({
      rows: [
        {
          skill: "add",
          template: "two-numbers",
          level: 2,
          unmatched: 1,
          wrong: 1,
        },
        {
          skill: "add",
          template: "two-numbers",
          level: 1,
          unmatched: 1,
          wrong: 3,
        },
      ],
      didntKnow: 1,
    });
  });
});
