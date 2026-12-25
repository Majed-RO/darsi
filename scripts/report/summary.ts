// The evaluation report's figures (ADR 022), but for what followed a
// misconception (matches.ts). Progress is worked out by the app's own rules,
// never by a copy of them.

import { DIDNT_KNOW } from "../../domain/answer.ts";
import { isPractice, isUnmatchedWrong } from "../../domain/attempt.ts";
import type { UnitBundle } from "../../domain/content.ts";
import { diagnosticOf, type SkillResult } from "../../domain/diagnostic.ts";
import type { Level } from "../../domain/item.ts";
import { progressIn, type SkillProgress } from "../../domain/mastery.ts";
import { levelFromAttempts } from "../../domain/practice-round.ts";
import {
  dayCounter,
  type Question,
  questionsOf,
  type Session,
  type StoredAnswer,
} from "./answers.ts";

/** An answer received this long after it was given waited on the phone. */
export const LATE_MS = 5 * 60 * 1000;

/** A phone's clock is rarely exact: less than this isn't worth a look. */
const CLOCK_SLACK_MS = 60 * 1000;

const delayOf = (a: StoredAnswer) =>
  Date.parse(a.receivedAt) - Date.parse(a.answeredAt);

// ---------------------------------------------------------------------------
// How the answers were checked and sent

/** How many answers each template has, the most first. */
export type TemplateCount = { skill: string; template: string; count: number };

export type Checking = {
  total: number;
  /** The server gives another verdict: right for wrong, or the reverse. */
  differs: TemplateCount[];
  /** The server couldn't check, such as after the template changed. */
  unchecked: TemplateCount[];
  /**
   * The same verdict, but flagged: another misconception, or a subject that
   * isn't in the student's class.
   */
  otherwiseFlagged: number;
};

export function checkingOf(answers: readonly StoredAnswer[]): Checking {
  return {
    total: answers.length,
    differs: byTemplate(
      answers.filter(
        (a) => a.serverCorrect !== null && a.serverCorrect !== a.correct,
      ),
    ),
    unchecked: byTemplate(answers.filter((a) => a.serverCorrect === null)),
    otherwiseFlagged: answers.filter(
      (a) => a.flagged && a.serverCorrect === a.correct,
    ).length,
  };
}

function byTemplate(answers: readonly StoredAnswer[]): TemplateCount[] {
  const groups = Map.groupBy(answers, (a) => `${a.skill}/${a.templateId}`);
  return [...groups.values()]
    .map((group) => ({
      skill: group[0]!.skill,
      template: group[0]!.templateId,
      count: group.length,
    }))
    .toSorted((a, b) => b.count - a.count);
}

export type Sync = {
  total: number;
  late: number;
  /** Dated after they were received, so the phone's clock was ahead. */
  fromTheFuture: number;
  /** Those of them by more than a minute. */
  farFromTheFuture: number;
  /** Answers to a try that another answer, with another ID, already gave. */
  sameTryAgain: number;
  /** Second tries whose first try the server doesn't have. */
  withoutFirstTry: number;
};

export function syncOf(answers: readonly StoredAnswer[]): Sync {
  const tries = new Set(answers.map((a) => `${a.itemKey}/${a.tryNumber}`));
  const count = (is: (a: StoredAnswer) => boolean) => answers.filter(is).length;
  return {
    total: answers.length,
    late: count((a) => delayOf(a) > LATE_MS),
    fromTheFuture: count((a) => delayOf(a) < 0),
    farFromTheFuture: count((a) => delayOf(a) < -CLOCK_SLACK_MS),
    sameTryAgain: answers.length - tries.size,
    withoutFirstTry: count(
      (a) => a.tryNumber > 1 && !tries.has(`${a.itemKey}/1`),
    ),
  };
}

// ---------------------------------------------------------------------------
// Practice and hints, session by session

export type SessionRow = {
  number: number;
  day: number;
  /** Answers to the diagnostic. */
  diagnostic: number;
  /** Questions of practice first answered in the session. */
  questions: number;
  outcomes: Record<Question["outcome"], number>;
  /** Questions with a hint opened before one of their answers. */
  hinted: number;
  /** Questions whose first answer was wrong. */
  firstWrong: number;
  /** Those of them with a new hint opened before the second answer. */
  hintAfterWrong: number;
};

export function sessionRows(
  sessions: readonly Session[],
  questions: readonly Question[],
): SessionRow[] {
  return sessions.map(({ number, day, answers }) => {
    const ids = new Set(answers.map((a) => a.id));
    // By its first answer, so a question is in one session only.
    const own = questions.filter((q) => ids.has(q.first.id));
    const wrong = own.filter((q) => !q.first.correct);
    const outcomes = { clean: 0, helped: 0, wrong: 0, unfinished: 0 };
    for (const { outcome } of own) outcomes[outcome] += 1;
    return {
      number,
      day,
      diagnostic: answers.filter((a) => !isPractice(a)).length,
      questions: own.length,
      outcomes,
      hinted: own.filter((q) => q.tries.some((a) => a.hintsBefore > 0)).length,
      firstWrong: wrong.length,
      hintAfterWrong: wrong.filter(
        (q) => q.second && q.second.hintsBefore > q.first.hintsBefore,
      ).length,
    };
  });
}

// ---------------------------------------------------------------------------
// Each skill's progress

/** A skill mastered, or no longer mastered, and the day of the answer. */
export type MasteryStep = { step: "mastered" | "lost"; day: number };

export type SkillRow = {
  id: string;
  /** The diagnostic's result, if it tested the skill. */
  tested?: SkillResult;
  state: SkillProgress["state"];
  /** The practice level, once there's been practice. */
  level?: Level;
  /** Questions of practice. */
  questions: number;
  steps: MasteryStep[];
};

export type UnitSummary = {
  unit: string;
  diagnostic: { listed: boolean; finished: boolean; start?: string };
  skills: SkillRow[];
  /**
   * The skills the diagnostic tested and that weren't passed: how many, how
   * many were mastered at some point, and how many still are.
   */
  toLearn: { skills: number; mastered: number; stillMastered: number };
};

/**
 * A unit's progress, with today's content and rules.
 *
 * @param answers all the student's answers, in order.
 */
export function unitSummary(
  unit: UnitBundle,
  topLevelOf: (skill: string) => Level,
  answers: readonly StoredAnswer[],
): UnitSummary {
  const day = dayCounter(answers);
  const { diagnostic, skills: progress } = progressIn(
    unit,
    answers,
    topLevelOf,
  );
  const skills = unit.skills.map(({ id }): SkillRow => {
    const own = answers.filter(
      (a) =>
        a.skill === id &&
        a.curriculum === unit.curriculum &&
        a.subject === unit.subject,
    );
    const questions = questionsOf(own).length;
    const tested = diagnostic.results.get(id);
    return {
      id,
      ...(tested && { tested }),
      state: progress.get(id)!.state,
      ...(questions > 0 && {
        level: levelFromAttempts(
          answers,
          {
            curriculum: unit.curriculum,
            subject: unit.subject,
            grade: unit.grade,
            unit: unit.unit,
            skill: id,
          },
          topLevelOf(id),
        ).level,
      }),
      questions,
      steps: masterySteps(unit, topLevelOf, id, own.filter(isPractice), day),
    };
  });
  const toLearn = skills.filter((s) => s.tested && s.tested !== "passed");
  return {
    unit: unit.unit,
    diagnostic: {
      listed: unit.diagnostic.length > 0,
      finished: diagnosticOf(unit, answers).next === undefined,
      ...(diagnostic.start !== undefined && { start: diagnostic.start }),
    },
    skills,
    toLearn: {
      skills: toLearn.length,
      mastered: toLearn.filter((s) => s.steps.length > 0).length,
      stillMastered: toLearn.filter((s) => s.state === "mastered").length,
    },
  };
}

/**
 * When a skill was mastered and lost, from its practice answers given one
 * after another. The rule reads nothing else for mastery.
 */
function masterySteps(
  unit: UnitBundle,
  topLevelOf: (skill: string) => Level,
  skill: string,
  practice: readonly StoredAnswer[],
  day: (answer: StoredAnswer) => number,
): MasteryStep[] {
  const steps: MasteryStep[] = [];
  let mastered = false;
  practice.forEach((answer, i) => {
    const { skills } = progressIn(unit, practice.slice(0, i + 1), topLevelOf);
    const now = skills.get(skill)!.state === "mastered";
    if (now !== mastered) {
      steps.push({ step: now ? "mastered" : "lost", day: day(answer) });
    }
    mastered = now;
  });
  return steps;
}

// ---------------------------------------------------------------------------
// Wrong answers no misconception explains

export type UnmatchedRow = {
  skill: string;
  template: string;
  level: Level;
  unmatched: number;
  /** Every wrong answer to the template, "I don't know" left out. */
  wrong: number;
};

export type Unmatched = { rows: UnmatchedRow[]; didntKnow: number };

export function unmatchedOf(answers: readonly StoredAnswer[]): Unmatched {
  const wrong = answers.filter((a) => !a.correct && a.answer !== DIDNT_KNOW);
  const groups = Map.groupBy(
    wrong,
    (a) => `${a.skill}/${a.templateId}/${a.level}`,
  );
  return {
    rows: [...groups.values()]
      .map((group) => ({
        skill: group[0]!.skill,
        template: group[0]!.templateId,
        level: group[0]!.level,
        unmatched: group.filter(isUnmatchedWrong).length,
        wrong: group.length,
      }))
      .filter((row) => row.unmatched > 0)
      .toSorted((a, b) => b.unmatched - a.unmatched),
    didntKnow: answers.filter((a) => a.answer === DIDNT_KNOW).length,
  };
}
