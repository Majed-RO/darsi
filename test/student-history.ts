// A made-up student's answers, for testing what's worked out from them: each
// one is given a second after the last, unless time is moved on.

import type { AttemptKind } from "@/domain/attempt";
import type { DiagnosticUnit } from "@/domain/diagnostic";
import type { Level } from "@/domain/item";
import type { ProgressAttempt } from "@/domain/mastery";

/**
 * How a question went: right or wrong on the first try, right on the second
 * (a wrong answer, then a right one), or right or wrong after a hint.
 */
export type Went = "right" | "wrong" | "second" | "hinted" | "hinted-wrong";

const START = Date.UTC(2026, 11, 23, 8);

/** A UUID made from a number, in the number's order. */
const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export class StudentHistory {
  readonly attempts: ProgressAttempt[] = [];
  /** The student's clock: the time of the last answer, in milliseconds. */
  now = START;
  #count = 0;
  readonly #unit: DiagnosticUnit;

  constructor(unit: DiagnosticUnit) {
    this.#unit = unit;
  }

  /** Lets time pass. */
  wait(ms: number): this {
    this.now += ms;
    return this;
  }

  /** Practice on a skill, one question after another, at one level. */
  practise(
    skill: string,
    level: Level,
    went: readonly Went[],
    kind: AttemptKind = "practice",
  ): this {
    for (const how of went) {
      const itemKey = uuid(1_000_000 + this.#count);
      const hintsBefore = how.startsWith("hinted") ? 1 : 0;
      const first = how === "right" || how === "hinted";
      this.#answer({
        kind,
        skill,
        level,
        itemKey,
        hintsBefore,
        correct: first,
      });
      if (how === "second") {
        this.#answer({
          kind,
          skill,
          level,
          itemKey,
          tryNumber: 2,
          correct: true,
        });
      }
    }
    return this;
  }

  /** The diagnostic's two questions on a skill, this many of them right. */
  diagnose(skill: string, right: 0 | 1 | 2): this {
    ([1, 2] as const).forEach((level, question) =>
      this.#answer({
        kind: "diagnostic",
        skill,
        level,
        correct: question < right,
      }),
    );
    return this;
  }

  #answer(
    given: Pick<ProgressAttempt, "kind" | "skill" | "level" | "correct"> &
      Partial<ProgressAttempt>,
  ) {
    this.#count += 1;
    this.now += 1000;
    const { curriculum, subject, grade, unit } = this.#unit;
    this.attempts.push({
      id: uuid(this.#count),
      curriculum,
      subject,
      grade,
      unit,
      templateId: "t",
      numbers: { a: this.#count },
      itemKey: uuid(2_000_000 + this.#count),
      tryNumber: 1,
      hintsBefore: 0,
      answeredAt: new Date(this.now).toISOString(),
      ...given,
    });
  }
}
