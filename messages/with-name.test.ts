import { describe, expect, it } from "vitest";

import { ar } from "./ar";
import { NAME, withName } from "./with-name";

describe("withName", () => {
  it("puts the name in place of the placeholder", () => {
    expect(withName(`أحسنت يا ${NAME}! إجابة صحيحة.`, "تميم")).toBe(
      "أحسنت يا تميم! إجابة صحيحة.",
    );
  });

  it("keeps the name whole, as typed", () => {
    expect(withName(`لا بأس يا ${NAME}.`, "عبد الله")).toBe(
      "لا بأس يا عبد الله.",
    );
    expect(withName(`لا بأس يا ${NAME}.`, "$& $1")).toBe("لا بأس يا $& $1.");
  });

  it("leaves a text without the placeholder as it is", () => {
    expect(withName("لا بأس، حاول مرة أخرى.", "تميم")).toBe(
      "لا بأس، حاول مرة أخرى.",
    );
  });
});

describe("the practice texts that name the student", () => {
  const round = ar.practice.round;
  const named = (texts: readonly string[]) =>
    texts.filter((t) => t.includes(NAME)).length;

  // In every message, the name would soon read as mechanical.
  it("are one text of each list that takes turns", () => {
    expect(
      [round.right.firstTry, round.right.secondTry, round.tryAgain].map(named),
    ).toEqual([1, 1, 1]);
  });

  it("include every line of the summary, shown once a round", () => {
    const lines = Object.values(round.summary.verdict);
    expect(named(lines)).toBe(lines.length);
  });

  it("include the line on a skill mastered, once", () => {
    const { before, after } = round.summary.mastered;
    expect([before, after].map((part) => part.split(NAME).length - 1)).toEqual([
      1, 0,
    ]);
  });
});
