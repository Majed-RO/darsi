import { describe, expect, it } from "vitest";

import {
  Answers,
  matched,
  RIGHT,
  type Try,
  UNIT,
  WRONG,
} from "@/test/stored-answers";

import type { StoredAnswer } from "./answers.ts";
import { reportText } from "./markdown.ts";

const textOf = (answers: readonly StoredAnswer[], unreadable = 0) =>
  reportText({ answers, unreadable, units: [UNIT], topLevelOf: () => 1 });

/** The section with this title, up to the next one. */
const section = (text: string, title: string) =>
  text.split("\n## ").find((part) => part.startsWith(title)) ?? "";

describe("reportText", () => {
  it("tells each match as a story, with no question or answer", () => {
    const { all } = new Answers()
      .question("add", 1, matched("swapped"), { correct: true, hintsBefore: 1 })
      .question("add", 1, RIGHT);
    expect(section(textOf(all), "Each match")).toContain(
      "- Day 1, `add`, level 1, `swapped`: second try right, after a hint; next question on the skill, at the same level, right without help; not matched again.",
    );
  });

  it("holds no answer, number, ID or date of practice", () => {
    const secret: Try = {
      answer: "987654",
      numbers: { a: 456789 },
      seed: 123456789,
    };
    const { all } = new Answers()
      .diagnose("add", { ...WRONG, ...secret }, { ...RIGHT, ...secret })
      .question("add", 1, { ...matched("swapped"), ...secret }, secret)
      .question("add", 1, { ...WRONG, ...secret, serverCorrect: true });
    const text = textOf(all);
    for (const word of ["987654", "456789", "123456789", "2026", "06:0"]) {
      expect(text).not.toContain(word);
    }
    for (const { id, itemKey } of all) {
      expect(text).not.toContain(id);
      expect(text).not.toContain(itemKey);
    }
  });

  it("carries the caution wherever something follows a message", () => {
    const caution =
      "Observed sequences; not evidence that the message caused the change.";
    const text = textOf(new Answers().question("add", 1, matched("x")).all);
    expect(section(text, "Misconceptions").split(caution)).toHaveLength(3);
    expect(section(text, "Each match").split(caution)).toHaveLength(2);
  });

  it("says when there are too few cases, up to 9", () => {
    const times = (n: number) =>
      Array.from({ length: n }).reduce<Answers>(
        (made) => made.question("add", 1, matched("swapped"), RIGHT),
        new Answers(),
      ).all;
    const row = (n: number) =>
      section(textOf(times(n)), "Misconceptions")
        .split("\n")
        .find((line) => line.startsWith("| `swapped`"));
    expect(row(9)).toContain("too few to read");
    expect(row(10)).not.toContain("too few to read");
  });

  it("names the content versions, and which is today's", () => {
    const [old, today] = new Answers()
      .question("add", 1, { contentVersion: "bbbbbbbbbbbbbbbb" })
      .question("add", 1, RIGHT).all;
    const text = section(textOf([old!, today!]), "Content");
    expect(text).toContain("- sums, version bbbbbbbbbbbbbbbb: 1 answer\n");
    expect(text).toContain(
      "- sums, version aaaaaaaaaaaaaaaa: 1 answer (today's)",
    );
  });

  it("rounds the target up, to at least half of the skills", () => {
    const { all } = new Answers()
      .diagnose("add", WRONG, WRONG)
      .diagnose("subtract", WRONG, RIGHT)
      .diagnose("multiply", RIGHT, WRONG);
    expect(section(textOf(all), "Skills")).toContain("0 of 3 (target 2)");
  });

  it("reports a student without answers, and answers left out", () => {
    const text = textOf([], 2);
    expect(text).toContain("Sessions: 0");
    expect(section(text, "Checking")).toContain("left out of this report: 2");
  });

  it("counts answers in a unit today's content doesn't have", () => {
    const { all } = new Answers().question("add", 1, { unit: "gone" });
    expect(section(textOf(all), "Content")).toContain(
      "1 answer in units that today's content doesn't have",
    );
  });
});
