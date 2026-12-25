import { describe, expect, it } from "vitest";

import { Answers, RIGHT, WRONG } from "@/test/stored-answers";

import { dayCounter, inOrder, questionsOf, sessionsOf } from "./answers.ts";

const MINUTE = 60_000;

/** Two answers, this long apart. */
const apart = (ms: number) =>
  new Answers()
    .question("add", 1, RIGHT)
    // Each answer already comes a minute after the last.
    .wait(ms - MINUTE)
    .question("add", 1, RIGHT).all;

/** One answer at each of these times. */
const at = (...times: string[]) => {
  const { all } = times.reduce(
    (made) => made.question("add", 1, RIGHT),
    new Answers(),
  );
  return all.map((a, i) => ({ ...a, answeredAt: times[i]! }));
};

describe("sessionsOf", () => {
  it("starts a session after exactly 30 minutes without an answer", () => {
    expect(sessionsOf(apart(30 * MINUTE))).toHaveLength(2);
    expect(sessionsOf(apart(30 * MINUTE - 1))).toHaveLength(1);
  });

  it("counts every kind of answer", () => {
    const { all } = new Answers()
      .diagnose("add", RIGHT, WRONG)
      .question("add", 1, RIGHT);
    expect(sessionsOf(all).map((s) => s.answers.length)).toEqual([3]);
  });

  it("goes by when answers were given, not when they arrived", () => {
    const answers = apart(2 * MINUTE).map((a, i) => ({
      ...a,
      receivedAt: new Date(Date.parse(a.answeredAt) + i * 90 * MINUTE).toJSON(),
    }));
    expect(sessionsOf(answers)).toHaveLength(1);
  });

  it("keeps a session that goes past midnight on the day it began", () => {
    const answers = at("2026-12-23T21:50:00.000Z", "2026-12-23T22:10:00.000Z");
    expect(sessionsOf(answers).map((s) => s.day)).toEqual([1]);
  });

  it("finds none without answers", () => {
    expect(sessionsOf([])).toEqual([]);
  });
});

describe("dayCounter", () => {
  it("counts the days in Palestine, from the first answer's", () => {
    // Midnight there is 22:00 UTC in winter.
    const answers = at(
      "2026-12-23T21:59:59.000Z",
      "2026-12-23T22:00:00.000Z",
      "2026-12-27T10:00:00.000Z",
    );
    expect(answers.map(dayCounter(answers))).toEqual([1, 2, 5]);
  });

  it("isn't moved by a change of clocks", () => {
    // 27 March 2027 has 23 hours there.
    const answers = at("2027-03-26T10:00:00.000Z", "2027-03-28T10:00:00.000Z");
    expect(answers.map(dayCounter(answers))).toEqual([1, 3]);
  });
});

describe("inOrder", () => {
  it("orders by time, then by ID", () => {
    const [a, b, c] = new Answers()
      .question("add", 1, RIGHT)
      .question("add", 1, RIGHT)
      .question("add", 1, RIGHT).all;
    const sameTime = { ...c!, answeredAt: b!.answeredAt };
    expect(inOrder([sameTime, b!, a!]).map((x) => x.id)).toEqual([
      a!.id,
      b!.id,
      c!.id,
    ]);
  });
});

describe("questionsOf", () => {
  it("groups the tries of practice, and leaves the diagnostic out", () => {
    const { all } = new Answers()
      .diagnose("add", RIGHT, RIGHT)
      .question("add", 1, RIGHT)
      .question("add", 1, WRONG, RIGHT)
      .question("add", 1, { correct: true, hintsBefore: 1 })
      .question("add", 1, WRONG, WRONG)
      .question("add", 1, WRONG);
    expect(questionsOf(all).map((q) => q.outcome)).toEqual([
      "clean",
      "helped",
      "helped",
      "wrong",
      "unfinished",
    ]);
  });
});
