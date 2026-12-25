// What was observed after a misconception's message (ADR 022): sequences with
// their counts, never the message's effect. Chance, an easier question, the
// second try, a hint, more practice or someone's help can each explain a right
// answer that follows, so the same is counted after answers with no message.

import { isPractice } from "../../domain/attempt.ts";
import {
  dayCounter,
  type Question,
  questionsOf,
  type StoredAnswer,
} from "./answers.ts";

/** The student's next question on the same skill, and how its level moved. */
export type Next = {
  level: "same" | "higher" | "lower";
  outcome: Question["outcome"];
};

/** A question whose answer matched a misconception, and what came after. */
export type Match = {
  misconception: string;
  skill: string;
  level: number;
  day: number;
  /**
   * The try after the message, when the first one matched: right, right after
   * a hint, the same mistake again, another wrong answer, or none given.
   * Undefined when it was the second try that matched: there's no third.
   */
  secondTry?: "right" | "right-after-hint" | "same" | "wrong" | "none";
  next?: Next;
  /** Later questions, on any skill of the subject, that matched it again. */
  again: number;
};

/** The next question after each question of one kind. */
export type AfterRow = {
  after: "matched" | "ambiguous" | "unmatched" | "right";
  questions: number;
  /** By the next question's level: how many, and those right without help. */
  next: Record<Next["level"], { questions: number; clean: number }>;
};

export type MisconceptionRow = {
  misconception: string;
  /** Questions of practice, where the student saw its message. */
  questions: number;
  /** Answers to the diagnostic, which shows no message. */
  diagnostic: number;
  secondTry: { given: number; right: number };
  /** The next questions at the same level, and those right without help. */
  next: { questions: number; clean: number };
  /** Questions with a later one that matched it again. */
  again: number;
};

export type Misconceptions = {
  rows: MisconceptionRow[];
  /** The misconceptions an answer matched together, and how often. */
  ambiguous: { misconceptions: string[]; answers: number }[];
  after: AfterRow[];
  matches: Match[];
};

/** @param answers all the student's answers, in order. */
export function misconceptionsOf(
  answers: readonly StoredAnswer[],
): Misconceptions {
  const questions = questionsOf(answers);
  const day = dayCounter(answers);
  const nextOf = nextQuestions(questions);
  const matches = questions.flatMap((question, i) =>
    matchesIn(question).map(({ misconception, secondTry }): Match => ({
      misconception,
      skill: question.first.skill,
      level: question.first.level,
      day: day(question.first),
      ...(secondTry && { secondTry }),
      ...(nextOf[i] && { next: nextOf[i] }),
      again: questions
        .slice(i + 1)
        .filter(
          (q) =>
            sameSubject(q.first, question.first) &&
            q.tries.some((a) => a.misconceptionId === misconception),
        ).length,
    })),
  );
  return {
    rows: rowsOf(matches, answers),
    ambiguous: ambiguousOf(answers),
    after: (["matched", "ambiguous", "unmatched", "right"] as const).map(
      (kind) => afterRow(kind, questions, nextOf),
    ),
    matches,
  };
}

/** Each question's next one on the same skill, if there is one. */
function nextQuestions(questions: readonly Question[]): (Next | undefined)[] {
  return questions.map((question, i) => {
    const next = questions
      .slice(i + 1)
      .find(
        (q) =>
          q.first.skill === question.first.skill &&
          sameSubject(q.first, question.first),
      );
    if (!next) return undefined;
    const change = next.first.level - question.first.level;
    return {
      level: change === 0 ? "same" : change > 0 ? "higher" : "lower",
      outcome: next.outcome,
    };
  });
}

/** A skill's ID and a misconception's are unique within their subject only. */
function sameSubject(a: StoredAnswer, b: StoredAnswer): boolean {
  return a.curriculum === b.curriculum && a.subject === b.subject;
}

/**
 * The misconceptions a question matched. The same one on both tries counts
 * once, as in the app's own rule for a repeated mistake.
 */
function matchesIn({
  first,
  second,
  tries,
}: Question): Pick<Match, "misconception" | "secondTry">[] {
  const ids = new Set(tries.flatMap((a) => a.misconceptionId ?? []));
  return [...ids].map((misconception) =>
    first.misconceptionId === misconception
      ? { misconception, secondTry: secondTryOf(misconception, second) }
      : { misconception },
  );
}

function secondTryOf(
  misconception: string,
  second: StoredAnswer | undefined,
): Match["secondTry"] {
  if (!second) return "none";
  if (second.correct) {
    return second.hintsBefore > 0 ? "right-after-hint" : "right";
  }
  return second.misconceptionId === misconception ? "same" : "wrong";
}

/** What a question showed, for comparing what came after; one kind each. */
function kindOf({ tries, outcome }: Question): AfterRow["after"] | undefined {
  if (tries.some((a) => a.misconceptionId !== null)) return "matched";
  if (tries.some((a) => a.ambiguousMisconceptionIds.length > 0)) {
    return "ambiguous";
  }
  if (tries.some((a) => !a.correct)) return "unmatched";
  // Right after a hint is neither a mistake nor an answer without help.
  return outcome === "clean" ? "right" : undefined;
}

function afterRow(
  after: AfterRow["after"],
  questions: readonly Question[],
  nextOf: readonly (Next | undefined)[],
): AfterRow {
  const row: AfterRow = {
    after,
    questions: 0,
    next: {
      same: { questions: 0, clean: 0 },
      higher: { questions: 0, clean: 0 },
      lower: { questions: 0, clean: 0 },
    },
  };
  questions.forEach((question, i) => {
    if (kindOf(question) !== after) return;
    row.questions += 1;
    const next = nextOf[i];
    if (!next) return;
    row.next[next.level].questions += 1;
    if (next.outcome === "clean") row.next[next.level].clean += 1;
  });
  return row;
}

function rowsOf(
  matches: readonly Match[],
  answers: readonly StoredAnswer[],
): MisconceptionRow[] {
  const diagnostic = answers.filter((a) => !isPractice(a));
  const ids = new Set([
    ...matches.map((m) => m.misconception),
    ...diagnostic.flatMap((a) => a.misconceptionId ?? []),
  ]);
  return [...ids]
    .map((misconception): MisconceptionRow => {
      const own = matches.filter((m) => m.misconception === misconception);
      const tried = own.filter((m) => m.secondTry && m.secondTry !== "none");
      const next = own.filter((m) => m.next?.level === "same");
      return {
        misconception,
        questions: own.length,
        diagnostic: diagnostic.filter(
          (a) => a.misconceptionId === misconception,
        ).length,
        secondTry: {
          given: tried.length,
          right: tried.filter((m) => m.secondTry!.startsWith("right")).length,
        },
        next: {
          questions: next.length,
          clean: next.filter((m) => m.next!.outcome === "clean").length,
        },
        again: own.filter((m) => m.again > 0).length,
      };
    })
    .toSorted(
      (a, b) => b.questions - a.questions || b.diagnostic - a.diagnostic,
    );
}

function ambiguousOf(
  answers: readonly StoredAnswer[],
): Misconceptions["ambiguous"] {
  const groups = Map.groupBy(
    answers.filter((a) => a.ambiguousMisconceptionIds.length > 0),
    (a) => a.ambiguousMisconceptionIds.toSorted().join("/"),
  );
  return [...groups.values()]
    .map((group) => ({
      misconceptions: group[0]!.ambiguousMisconceptionIds.toSorted(),
      answers: group.length,
    }))
    .toSorted((a, b) => b.answers - a.answers);
}
