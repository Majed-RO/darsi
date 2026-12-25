// A student's stored answers, as the evaluation report reads them (ADR 022):
// in order, by question, by session and by day. Everything here is worked out
// from the answers alone.
//
// These files run with Node's built-in TypeScript support, so imports are
// relative, with their extension.

import { type Attempt, isPractice } from "../../domain/attempt.ts";
import {
  type Outcome,
  outcomeOf as roundOutcomeOf,
} from "../../domain/practice-round.ts";

/** An answer as the server keeps it, without whose it is. */
export type StoredAnswer = Omit<Attempt, "studentId"> & {
  /** The server's verdict, or null when it couldn't check the answer. */
  serverCorrect: boolean | null;
  flagged: boolean;
  /** Whether the server found the answer's subject in the student's class. */
  placed: boolean;
  /** When the server stored it, by its own clock (ISO 8601, UTC). */
  receivedAt: string;
};

/** This long without an answer, or longer, and the next one starts a session. */
export const SESSION_GAP_MS = 30 * 60 * 1000;

/** The days are counted where the students are. */
const TIME_ZONE = "Asia/Hebron";

const DAY_MS = 24 * 60 * 60 * 1000;

const answeredAt = (answer: StoredAnswer) => Date.parse(answer.answeredAt);

/** The answers in the order they were given, as the app's rules read them. */
export function inOrder(answers: readonly StoredAnswer[]): StoredAnswer[] {
  return answers.toSorted(
    (a, b) => answeredAt(a) - answeredAt(b) || (a.id < b.id ? -1 : 1),
  );
}

export type Session = {
  /** From 1. */
  number: number;
  /** The day it began. */
  day: number;
  answers: StoredAnswer[];
};

/**
 * The sessions, guessed from the times of the answers: nothing records when
 * Darsi was opened or closed.
 *
 * @param answers in order.
 */
export function sessionsOf(answers: readonly StoredAnswer[]): Session[] {
  const day = dayCounter(answers);
  const sessions: Session[] = [];
  let last = -Infinity;
  for (const answer of answers) {
    const at = answeredAt(answer);
    if (at - last >= SESSION_GAP_MS) {
      sessions.push({
        number: sessions.length + 1,
        day: day(answer),
        answers: [],
      });
    }
    sessions.at(-1)!.answers.push(answer);
    last = at;
  }
  return sessions;
}

/**
 * Gives each answer its day: 1 for the day of the first answer, 2 for the day
 * after it, whether or not the student practised in between.
 *
 * @param answers in order.
 */
export function dayCounter(
  answers: readonly StoredAnswer[],
): (answer: StoredAnswer) => number {
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  // "2026-12-25" read as UTC, so a change of clocks can't move a day.
  const dayOf = (answer: StoredAnswer) =>
    Date.parse(format.format(answeredAt(answer))) / DAY_MS;
  const first = answers[0] ? dayOf(answers[0]) : 0;
  return (answer) => dayOf(answer) - first + 1;
}

/** A question of practice, with its tries in order. */
export type Question = {
  first: StoredAnswer;
  /** The second try, if there was one. */
  second?: StoredAnswer;
  tries: StoredAnswer[];
  /** `unfinished`: left after a wrong first try. */
  outcome: Outcome | "unfinished";
};

/**
 * The questions of practice, in the order they were first answered; the
 * diagnostic's are left out, since they give one try, no hint and no message.
 *
 * @param answers in order.
 */
export function questionsOf(answers: readonly StoredAnswer[]): Question[] {
  const byKey = Map.groupBy(answers.filter(isPractice), (a) => a.itemKey);
  return [...byKey.values()].map((tries) => {
    const second = tries.find((a) => a.tryNumber === 2);
    return {
      first: tries.find((a) => a.tryNumber === 1) ?? tries[0]!,
      ...(second && { second }),
      tries,
      outcome: roundOutcomeOf(tries) ?? "unfinished",
    };
  });
}
