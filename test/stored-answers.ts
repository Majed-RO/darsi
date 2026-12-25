// Made-up answers for the report's tests: each one a minute after the last,
// unless time is moved on.

import type { UnitBundle } from "@/domain/content";
import type { ItemTemplate, Level } from "@/domain/item";
import type { StoredAnswer } from "@/scripts/report/answers";
import type { KnownContent } from "@/scripts/report/known-content";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Two skills, the second built on the first; the diagnostic lists both. */
export const UNIT: UnitBundle = {
  curriculum: "palestine",
  subject: "math",
  grade: 7,
  unit: "sums",
  title: "الجمع",
  published: true,
  contentVersion: "aaaaaaaaaaaaaaaa",
  diagnostic: ["add", "subtract"],
  skills: [
    { id: "add", prerequisites: [] },
    { id: "subtract", prerequisites: ["add"] },
    { id: "multiply", prerequisites: ["subtract"] },
  ].map(({ id, prerequisites }) => ({
    id,
    title: id,
    kind: "core",
    prerequisites,
    lesson: {} as UnitBundle["skills"][number]["lesson"],
  })),
};

/** Today's content: the unit, a template for each skill, two misconceptions. */
export const CONTENT: KnownContent = {
  units: [UNIT],
  templates: UNIT.skills.map(({ id }) => ({
    curriculum: UNIT.curriculum,
    subject: UNIT.subject,
    grade: UNIT.grade,
    unit: UNIT.unit,
    skill: id,
    templates: [{ id: "two-numbers" } as ItemTemplate],
  })),
  misconceptions: [
    {
      curriculum: UNIT.curriculum,
      subject: UNIT.subject,
      entries: ["added", "swapped"].map((id) => ({
        id,
        title: id,
        belief: id,
        review: [],
        reviewed: true,
        source: "teaching",
        retired: false,
      })),
    },
  ],
};

/** One try at a question. */
export type Try = Partial<StoredAnswer>;

export const RIGHT: Try = { correct: true };
export const WRONG: Try = { correct: false };
export const matched = (misconceptionId: string): Try => ({
  correct: false,
  misconceptionId,
});

export class Answers {
  readonly all: StoredAnswer[] = [];
  /** 8:00 on a winter's morning in Palestine. */
  #now = Date.UTC(2026, 11, 23, 6);
  #count = 0;

  wait(ms: number): this {
    this.#now += ms;
    return this;
  }

  /** A question of practice, with its tries. */
  question(skill: string, level: Level, ...tries: Try[]): this {
    const itemKey = uuid(1_000_000 + this.#count);
    tries.forEach((given, i) =>
      this.#add({ skill, level, itemKey, tryNumber: i + 1, ...given }),
    );
    return this;
  }

  /** The diagnostic's two answers on a skill. */
  diagnose(skill: string, ...answers: Try[]): this {
    answers.forEach((given, i) =>
      this.#add({
        kind: "diagnostic",
        skill,
        level: (i + 1) as Level,
        ...given,
      }),
    );
    return this;
  }

  #add(given: Try) {
    this.#count += 1;
    this.#now += 60_000;
    const correct = given.correct ?? true;
    this.all.push({
      id: uuid(this.#count),
      kind: "practice",
      curriculum: UNIT.curriculum,
      subject: UNIT.subject,
      grade: UNIT.grade,
      unit: UNIT.unit,
      contentVersion: UNIT.contentVersion,
      skill: "add",
      templateId: "two-numbers",
      templateVersion: 1,
      level: 1,
      seed: this.#count,
      numbers: { a: this.#count },
      itemKey: uuid(2_000_000 + this.#count),
      tryNumber: 1,
      hintsBefore: 0,
      answer: "5",
      correct,
      misconceptionId: null,
      ambiguousMisconceptionIds: [],
      serverCorrect: correct,
      flagged: false,
      placed: true,
      answeredAt: new Date(this.#now).toISOString(),
      receivedAt: new Date(this.#now + 2000).toISOString(),
      ...given,
    });
  }
}
