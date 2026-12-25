// Writes the evaluation report (ADR 022) as Markdown. It holds counts, the
// content's own IDs and day numbers: never a name, a code, an ID of a student
// or an answer, a date of practice, a question or an answer.

import type { UnitBundle } from "../../domain/content.ts";
import type { Level } from "../../domain/item.ts";
import {
  dayCounter,
  inOrder,
  questionsOf,
  sessionsOf,
  type StoredAnswer,
} from "./answers.ts";
import {
  type KnownContent,
  subjectPrefix,
  withKnownNames,
  withSubjectNames,
} from "./known-content.ts";
import {
  type AfterRow,
  type Match,
  type Misconceptions,
  misconceptionsOf,
  type Next,
} from "./matches.ts";
import {
  type Checking,
  checkingOf,
  type SessionRow,
  sessionRows,
  type SkillRow,
  type Sync,
  syncOf,
  type TemplateCount,
  type Unmatched,
  unmatchedOf,
  type UnitSummary,
  unitSummary,
} from "./summary.ts";

/** Below this many cases, a figure is too small to read anything into. */
export const ENOUGH = 10;

export type ReportInput = {
  /** One student's answers, in any order. */
  answers: readonly StoredAnswer[];
  /** Stored answers that today's rules can't read, so they're left out. */
  unreadable: number;
  topLevelOf: (unit: UnitBundle, skill: string) => Level;
} & KnownContent;

export function reportText({
  answers: given,
  unreadable,
  topLevelOf,
  ...content
}: ReportInput): string {
  const answers = withKnownNames(inOrder(given), content);
  const named = withSubjectNames(answers);
  const sessions = sessionRows(sessionsOf(answers), questionsOf(answers));
  const own = content.units.filter((u) => answers.some((a) => isIn(a, u)));
  const misconceptions = misconceptionsOf(named);
  return (
    [
      "# Evaluation report",
      "One student's practice, from the answers the server has. Counts and observed sequences: they describe what happened, and prove nothing about what caused it.",
      contentSection(answers, own),
      practiceSection(answers, sessions),
      checkingSection(checkingOf(named), unreadable),
      syncSection(syncOf(answers)),
      ...own.map((unit) =>
        skillsSection(
          subjectPrefix(answers)(unit) + unit.unit,
          unitSummary(unit, (skill) => topLevelOf(unit, skill), answers),
        ),
      ),
      hintsSection(sessions),
      misconceptionsSection(misconceptions),
      storiesSection(misconceptions.matches),
      unmatchedSection(unmatchedOf(named)),
      LIMITS,
    ].join("\n\n") + "\n"
  );
}

function isIn(answer: StoredAnswer, unit: UnitBundle): boolean {
  return (
    answer.curriculum === unit.curriculum &&
    answer.subject === unit.subject &&
    answer.grade === unit.grade &&
    answer.unit === unit.unit
  );
}

// ---------------------------------------------------------------------------
// Sections

function contentSection(
  answers: readonly StoredAnswer[],
  units: readonly UnitBundle[],
): string {
  const prefix = subjectPrefix(answers);
  const versions = Map.groupBy(answers, (a) => {
    const today = units.some(
      (u) => isIn(a, u) && u.contentVersion === a.contentVersion,
    );
    return `${prefix(a)}${a.unit}, ${today ? `today's version (${a.contentVersion})` : a.contentVersion}`;
  });
  return section("Content", [
    "Progress and mastery are worked out again with today's content and rules. If either changed during the test, they can differ from what the student saw then.",
    list(
      [...versions].map(
        ([version, own]) => `${version}: ${count(own.length, "answer")}`,
      ),
    ),
    "A name such as \"unknown skill 1\" stands for one that today's content doesn't have. It isn't shown, since it came from a phone and could be anything.",
    outsideToday(answers.filter((a) => !units.some((u) => isIn(a, u))).length),
  ]);
}

function outsideToday(answers: number): string {
  return answers > 0
    ? `${count(answers, "answer")} in units that today's content doesn't have: counted below, but with no skills table.`
    : "";
}

function practiceSection(
  answers: readonly StoredAnswer[],
  sessions: readonly SessionRow[],
): string {
  // Not the sessions' days: one that goes on past midnight has two.
  const days = new Set(answers.map(dayCounter(answers)));
  const kinds = Map.groupBy(answers, (a) => a.kind);
  return section("Practice", [
    list([
      `Sessions: ${sessions.length}, of which ${sessions.filter((s) => s.questions > 0).length} with practice (a new one after 30 minutes without an answer)`,
      `Days with an answer: ${days.size} (${[...days].map((d) => `day ${d}`).join(", ") || "none"})`,
      `Answers: ${answers.length}${answers.length > 0 ? ` (${[...kinds].map(([kind, own]) => `${kind} ${own.length}`).join(", ")})` : ""}`,
    ]),
    "Right: on the first try, without a hint. Helped: right on the second try or after a hint. Left: the student stopped after a wrong first try.",
    table(
      [
        "Session",
        "Day",
        "Diagnostic answers",
        "Practice questions",
        "Right",
        "Helped",
        "Wrong",
        "Left",
      ],
      sessions.map((s) => [
        s.number,
        s.day,
        s.diagnostic,
        s.questions,
        s.outcomes.clean,
        s.outcomes.helped,
        s.outcomes.wrong,
        s.outcomes.unfinished,
      ]),
    ),
  ]);
}

function checkingSection(checking: Checking, unreadable: number): string {
  const { total, differs, unchecked, otherwiseFlagged } = checking;
  return section("Checking", [
    `The server checked each of ${count(total, "answer")} again.`,
    list([
      `Another verdict than the phone's (target 0): ${withTemplates(differs)}`,
      `Couldn't be checked, such as after a template changed: ${withTemplates(unchecked)}`,
      `The same verdict, but flagged for another reason: ${otherwiseFlagged}`,
      `Stored answers this script can't read, left out of this report: ${unreadable}`,
    ]),
  ]);
}

function withTemplates(counts: readonly TemplateCount[]): string {
  const total = counts.reduce((sum, c) => sum + c.count, 0);
  if (total === 0) return "0";
  const templates = counts.map(
    (c) => `\`${c.skill}/${c.template}\` ${c.count}`,
  );
  return `${total} (${templates.join(", ")})`;
}

function syncSection(sync: Sync): string {
  return section("Sync", [
    list([
      `Received more than 5 minutes after being given: ${sync.late} of ${sync.total}. An estimate, since it depends on the phone's clock`,
      `Dated after they were received, so the phone's clock was ahead: ${sync.fromTheFuture}, by more than a minute in ${sync.farFromTheFuture}`,
      `The same try stored under two IDs, so counted twice (target 0): ${sync.sameTryAgain}`,
      `Second tries whose first try is missing (target 0): ${sync.withoutFirstTry}`,
    ]),
    "An answer sent twice under one ID is stored once, so repeated deliveries leave no trace here. Nor does a lost answer: compare the phone's waiting number before and after each time without a connection.",
  ]);
}

const STATES: Record<SkillRow["state"], string> = {
  "not-started": "not started",
  practising: "practising",
  mastered: "mastered",
  passed: "passed in the diagnostic",
  assumed: "assumed from the diagnostic",
};

const RESULTS = {
  passed: "passed",
  uncertain: "uncertain",
  "start-here": "start here",
};

function skillsSection(
  unit: string,
  { diagnostic, skills, toLearn }: UnitSummary,
): string {
  const start = diagnostic.start
    ? `\`${diagnostic.start}\``
    : "no skill, since each is passed or assumed";
  return section(`Skills: ${unit}`, [
    list([
      !diagnostic.listed
        ? "Diagnostic: this unit has none"
        : diagnostic.finished
          ? `Diagnostic: finished, suggesting to start with ${start}`
          : "Diagnostic: not finished, so its results can still change",
      criterion(toLearn),
    ]),
    "Only practice makes a skill mastered: one passed in the diagnostic, or assumed from it, isn't counted as mastered.",
    table(
      [
        "Skill",
        "Diagnostic",
        "Now",
        "Level",
        "Practice questions",
        "Mastery, in order",
      ],
      skills.map((s) => [
        `\`${s.id}\``,
        s.tested ? RESULTS[s.tested] : "not tested",
        STATES[s.state],
        s.level ?? "",
        s.questions,
        s.steps.map(({ step, day }) => `${step} day ${day}`).join(", "),
      ]),
    ),
  ]);
}

function criterion({
  skills,
  mastered,
  stillMastered,
}: UnitSummary["toLearn"]): string {
  const label = "Skills tested and not passed that were mastered";
  if (skills === 0) return `${label}: none to master`;
  return `${label}: ${mastered} of ${skills} (target ${Math.ceil(skills / 2)}); still mastered: ${stillMastered}`;
}

function hintsSection(sessions: readonly SessionRow[]): string {
  return section("Hints", [
    "A hint is recorded with the answer that follows it, so one opened without answering after it isn't here.",
    table(
      [
        "Session",
        "Day",
        "Practice questions",
        "With a hint",
        "First try wrong",
        "Of those, a new hint before the second",
      ],
      sessions
        .filter((s) => s.questions > 0)
        .map((s) => [
          s.number,
          s.day,
          s.questions,
          s.hinted,
          s.firstWrong,
          s.hintAfterWrong,
        ]),
    ),
    `A session with fewer than ${ENOUGH} questions is too few to read on its own.`,
  ]);
}

const CAUTION =
  "**Observed sequences; not evidence that the message caused the change.**";

const AFTER: Record<AfterRow["after"], string> = {
  matched: "A misconception, with its message",
  ambiguous: "Several misconceptions at once, with no message of their own",
  unmatched: "A wrong answer that matched none",
  right: "A right answer, first try, no hint",
};

function misconceptionsSection({
  rows,
  ambiguous,
  after,
}: Misconceptions): string {
  // Each figure has its own cases: 10 matches can have a single second try.
  const share = (part: number, cases: number) =>
    `${part} of ${cases}${cases < ENOUGH ? " (too few)" : ""}`;
  const next = ({ questions, clean }: { questions: number; clean: number }) =>
    share(clean, questions);
  return section("Misconceptions", [
    CAUTION,
    `"Too few": a figure from fewer than ${ENOUGH} cases, too few to read.`,
    table(
      [
        "Misconception",
        "Practice questions",
        "Diagnostic answers (no message)",
        "Second try right",
        "Next question, same level, right without help",
        "Matched again later",
      ],
      rows.map((r) => [
        `\`${r.misconception}\``,
        r.questions,
        r.diagnostic,
        share(r.secondTry.right, r.secondTry.given),
        next(r.next),
        share(r.again, r.questions),
      ]),
    ),
    "### Answers that matched several misconceptions",
    "Such an answer is attributed to none of them.",
    list(
      ambiguous.map(
        (a) =>
          `${a.misconceptions.map((id) => `\`${id}\``).join(" and ")}: ${a.answers}`,
      ),
    ),
    "### The next question on the same skill",
    CAUTION,
    "Each cell: right without help, of the questions that came next. A question can have no next one.",
    table(
      ["After", "Questions", "Same level", "Higher level", "Lower level"],
      after.map((row) => [
        AFTER[row.after],
        row.questions,
        next(row.next.same),
        next(row.next.higher),
        next(row.next.lower),
      ]),
    ),
  ]);
}

function storiesSection(matches: readonly Match[]): string {
  return section("Each match, and what came after", [
    CAUTION,
    list(matches.map(story)),
  ]);
}

const SECOND_TRY: Record<NonNullable<Match["secondTry"]>, string> = {
  right: "second try right",
  "right-after-hint": "second try right, after a hint",
  same: "the same mistake on the second try",
  wrong: "another wrong answer on the second try",
  none: "no second try",
};

const OUTCOMES: Record<Next["outcome"], string> = {
  clean: "right without help",
  helped: "right with help",
  wrong: "wrong",
  unfinished: "left after a wrong first try",
};

const LEVELS: Record<Next["level"], string> = {
  same: "at the same level",
  higher: "at a higher level",
  lower: "at a lower level",
};

function story(match: Match): string {
  const after = [
    match.secondTry
      ? SECOND_TRY[match.secondTry]
      : "matched on the second try, the last one",
    match.next
      ? `next question on the skill, ${LEVELS[match.next.level]}, ${OUTCOMES[match.next.outcome]}`
      : "no later question on the skill",
    match.again > 0
      ? `matched again in ${count(match.again, "later question")}`
      : "not matched again",
  ];
  return `Day ${match.day}, \`${match.skill}\`, level ${match.level}, \`${match.misconception}\`: ${after.join("; ")}.`;
}

function unmatchedSection({ rows, didntKnow }: Unmatched): string {
  return section("Wrong answers that matched no misconception", [
    "Where many gather, the content may be missing a message.",
    table(
      ["Skill", "Template", "Level", "Matched none", "Wrong answers", ""],
      rows.map((r) => [
        `\`${r.skill}\``,
        `\`${r.template}\``,
        r.level,
        r.unmatched,
        r.wrong,
        few(r.wrong),
      ]),
    ),
    `"I don't know yet" in the diagnostic, not counted above: ${didntKnow}.`,
  ]);
}

const LIMITS = section("What this report can't show", [
  list([
    "How long anything took, or how often Darsi was opened: neither is recorded",
    "Lessons read, second explanations opened, and hints with no answer after them",
    "Whether someone helped, or asked the student to practise",
    "What would have happened without a hint or a message",
  ]),
]);

// ---------------------------------------------------------------------------
// Markdown

function section(title: string, parts: readonly string[]): string {
  return [`## ${title}`, ...parts.filter((part) => part !== "")].join("\n\n");
}

function list(items: readonly string[]): string {
  return items.length > 0
    ? items.map((item) => `- ${item}`).join("\n")
    : "None.";
}

function table(
  head: readonly string[],
  rows: readonly (readonly (string | number)[])[],
): string {
  if (rows.length === 0) return "None.";
  const line = (cells: readonly (string | number)[]) =>
    `| ${cells.join(" | ")} |`;
  return [line(head), line(head.map(() => "---")), ...rows.map(line)].join(
    "\n",
  );
}

/** "1 answer", "2 answers". */
function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

function few(cases: number): string {
  return cases < ENOUGH ? "too few to read" : "";
}
