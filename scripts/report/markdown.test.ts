import { describe, expect, it } from "vitest";

import {
  Answers,
  CONTENT,
  matched,
  RIGHT,
  type Try,
  UNIT,
  WRONG,
} from "@/test/stored-answers";

import type { StoredAnswer } from "./answers.ts";
import { reportText } from "./markdown.ts";

const textOf = (answers: readonly StoredAnswer[], unreadable = 0) =>
  reportText({ answers, unreadable, ...CONTENT, topLevelOf: () => 1 });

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

  it("says of each figure when it has too few cases, up to 9", () => {
    // 11 matches, so 10 next questions, and a second try after the first n.
    const row = (n: number) => {
      const made = new Answers();
      for (let i = 0; i < 11; i += 1) {
        made.question("add", 1, matched("swapped"), ...(i < n ? [RIGHT] : []));
      }
      return section(textOf(made.all), "Misconceptions")
        .split("\n")
        .find((line) => line.startsWith("| `swapped`"));
    };
    expect(row(9)).toBe(
      "| `swapped` | 11 | 0 | 9 of 9 (too few) | 0 of 10 | 10 of 11 |",
    );
    expect(row(10)).toBe(
      "| `swapped` | 11 | 0 | 10 of 10 | 0 of 10 | 10 of 11 |",
    );
  });

  it("counts both days of a session that goes on past midnight", () => {
    // From 8:00 in the morning to 11:55 at night, then 0:15.
    const { all } = new Answers()
      .wait((15 * 60 + 54) * 60_000)
      .question("add", 1, RIGHT)
      .wait(19 * 60_000)
      .question("add", 1, RIGHT);
    const text = section(textOf(all), "Practice");
    expect(text).toContain("Sessions: 1,");
    expect(text).toContain("Days with an answer: 2 (day 1, day 2)");
  });

  it("counts the answers of each content version, and names only today's", () => {
    const { all } = new Answers()
      .question("add", 1, { contentVersion: "9812763498127634" })
      .question("add", 1, RIGHT);
    const text = section(textOf(all), "Content");
    expect(text).toContain("- sums, another version 1: 1 answer\n");
    expect(text).toContain(
      "- sums, today's version (aaaaaaaaaaaaaaaa): 1 answer\n",
    );
    expect(text).not.toContain("98127634");
  });

  it.each<[string, Try]>([
    ["curriculum", { curriculum: "98127634" }],
    ["subject", { subject: "98127634" }],
    ["unit", { unit: "98127634" }],
    ["skill", { skill: "98127634" }],
    ["template", { templateId: "98127634" }],
    ["misconception", { misconceptionId: "98127634" }],
    [
      "several misconceptions",
      { ambiguousMisconceptionIds: ["swapped", "98127634"] },
    ],
  ])("never shows a %s that isn't in today's content", (_, unknown) => {
    const { all } = new Answers()
      .diagnose("add", { ...WRONG, ...unknown, serverCorrect: null })
      .question("add", 1, { ...WRONG, ...unknown, serverCorrect: null });
    const text = textOf(all);
    expect(text).not.toContain("98127634");
    expect(text).toMatch(/unknown (subject|unit|skill|template|misconc)\w* 1/);
    expect(text).toContain("Answers: 2 (diagnostic 1, practice 1)");
  });

  it("keeps two subjects' misconceptions and skills apart", () => {
    const { all } = new Answers()
      .question("add", 1, matched("added"))
      .question("add", 1, { ...matched("added"), subject: "science" });
    const text = reportText({
      answers: all,
      unreadable: 0,
      units: [UNIT, { ...UNIT, subject: "science" }],
      templates: [],
      misconceptions: ["math", "science"].map((subject) => ({
        ...CONTENT.misconceptions[0]!,
        subject,
      })),
      topLevelOf: () => 1,
    });
    const rows = section(text, "Misconceptions");
    expect(rows).toContain("| `palestine/math/added` | 1 |");
    expect(rows).toContain("| `palestine/science/added` | 1 |");
    expect(text).toContain("## Skills: palestine/math/sums");
    expect(text).toContain("## Skills: palestine/science/sums");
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
