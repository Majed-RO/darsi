"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { randomSeed } from "@/client/random-seed";
import { addAnswer, getStore } from "@/client/store";
import { requestSync } from "@/client/sync";
import { savedAnswers } from "@/client/use-saved-answers";
import type { Answer, CompareSign } from "@/domain/answer";
import type { Attempt } from "@/domain/attempt";
import type { Block, UnitBundle } from "@/domain/content";
import {
  afterAnswer,
  canAskHint,
  misconceptionMessage,
  NEW_QUESTION,
  offersAnotherWay,
  questionOutcome,
  type QuestionState,
  reviewSuggestion,
  shownHints,
  withHint,
  workedSolution,
} from "@/domain/feedback";
import {
  type Checked,
  checkAnswer,
  type Item,
  type ItemTemplate,
  type ItemText,
  type Level,
  topLevel,
} from "@/domain/item";
import { pathIn, type Suggestion } from "@/domain/learning-path";
import { masteredByRound } from "@/domain/mastery";
import { hashOf } from "@/domain/practice-address";
import type { PracticeSubject } from "@/domain/practice-content";
import {
  afterItem,
  attemptFor,
  chooseItem,
  cleanCount,
  levelFromAttempts,
  type LevelState,
  type Outcome,
  ROUND_LENGTH,
  type RoundKind,
  roundVerdict,
  type SkillPlace,
} from "@/domain/practice-round";
import { ar } from "@/messages/ar";
import { inTurn } from "@/messages/in-turn";
import { withName } from "@/messages/with-name";
import { Button } from "@/ui/button";
import { ItemTextView, LessonBlocks, LessonLine } from "@/ui/lesson-content";
import { Loading } from "@/ui/loading";
import { NumberText } from "@/ui/number-text";

import { NextStep } from "./next-step";
import {
  AnswerForm,
  CompareSignText,
  QuestionText,
  SaveFailed,
} from "./question-parts";
import { BackLink, ScreenTitle } from "./screen-parts";

// A round of practice on one skill (domain/practice-round.ts): 5 questions,
// each answered on the keypad or with buttons, with a second try after a
// wrong answer. Every answer is saved on the phone at once, as an attempt in
// the student's queue, before the student sees whether it was right, so
// nothing answered is lost if they leave. The level the round starts at is
// worked out from the attempts already saved.
//
// Feedback follows domain/feedback.ts: the message of the misconception an
// answer shows, two hints on request, the worked solution after a second
// wrong answer, and, when a question ends, a suggested review of an earlier
// skill or the skill's second explanation. A round started from a suggested
// review is recorded as one, and leads back to the skill it was for.
//
// A round that makes the skill mastered (domain/mastery.ts) ends by saying
// so, with the next step.

const text = ar.practice.round;

/** A skill of the unit, and the address that opens it. */
type SkillLink = { title: string; href: string };

export function PracticeRoundScreen({
  subject,
  unit,
  skill,
  templates,
  topLevelOf,
  studentId,
  studentName,
  reviewFor,
}: {
  subject: PracticeSubject;
  unit: UnitBundle;
  skill: UnitBundle["skills"][number];
  /** The skill's item templates: at least one, as the build requires. */
  templates: readonly ItemTemplate[];
  /** The top level of a skill of the unit, from its item templates. */
  topLevelOf: (skill: string) => Level;
  studentId: string;
  /** The student's name as the teacher typed it, for some feedback texts. */
  studentName: string;
  /** The skill of the unit that suggested reviewing this one, if any. */
  reviewFor?: UnitBundle["skills"][number];
}) {
  const [round, setRound] = useState(0);
  const onSkill = { place: subject.place, unit: unit.unit };
  const lesson = hashOf({
    kind: "lesson",
    ...onSkill,
    skill: skill.id,
    ...(reviewFor && { reviewFor: reviewFor.id }),
  });
  // A review of another skill of the unit, suggested from this one.
  const reviewLink = (id: string): SkillLink | undefined => {
    const review = unit.skills.find((s) => s.id === id);
    return (
      review && {
        title: review.title,
        href: hashOf({
          kind: "lesson",
          ...onSkill,
          skill: id,
          reviewFor: skill.id,
        }),
      }
    );
  };
  return (
    <>
      <BackLink href={lesson}>{skill.title}</BackLink>
      <ScreenTitle>{skill.title}</ScreenTitle>
      <Round
        // Another round starts afresh, from the attempts saved so far.
        key={round}
        again={round > 0}
        kind={reviewFor ? "suggested-review" : "practice"}
        skill={{ ...subject.place, unit: unit.unit, skill: skill.id }}
        unit={unit}
        topLevelOf={topLevelOf}
        templates={templates}
        anotherWay={skill.anotherWay}
        library={subject.misconceptions}
        reviewLink={reviewLink}
        studentId={studentId}
        studentName={studentName}
        end={({ outcomes, mastered, saved }) => (
          <Summary
            clean={cleanCount(outcomes)}
            mastered={
              mastered
                ? {
                    title: skill.title,
                    unit,
                    suggestion: pathIn(unit, saved, topLevelOf).suggestion,
                  }
                : undefined
            }
            studentName={studentName}
            lesson={lesson}
            backTo={
              reviewFor && {
                title: reviewFor.title,
                href: hashOf({
                  kind: "practice",
                  ...onSkill,
                  skill: reviewFor.id,
                }),
              }
            }
            onAgain={() => setRound((r) => r + 1)}
          />
        )}
      />
    </>
  );
}

/** One question of the round, and how far the student got with it. */
type Question = {
  item: Item;
  /** Shared by every try at the question, so its attempts are grouped. */
  key: string;
  state: QuestionState;
  /** Earlier skills to review, suggested when the question ended. */
  review?: SkillLink[];
};

/** A round that's over, for the screen that says how it went. */
export type RoundEnd = {
  outcomes: readonly Outcome[];
  /** Whether the round made the skill mastered. */
  mastered: boolean;
  /**
   * The student's answers saved by then, the round's among them; none when
   * the phone's storage couldn't be read.
   */
  saved: readonly Attempt[];
  /** The phone's time then, in milliseconds. */
  at: number;
};

type RoundState = {
  level: LevelState;
  /** The questions so far: the last one is the current one. */
  questions: Question[];
  outcomes: Outcome[];
  /** Set once the round is over. */
  finished?: Omit<RoundEnd, "outcomes">;
  /**
   * The student's attempts: those saved before the round, then the round's
   * own, which a repeated misconception is looked for in.
   */
  attempts: Attempt[];
  /** The misconceptions whose review the round has already suggested. */
  suggested: string[];
};

/** What the round needs to know of the content, when a question ends. */
type RoundContent = {
  skill: SkillPlace;
  top: Level;
  fixedLevel: boolean;
  library: PracticeSubject["misconceptions"];
  reviewLink: (id: string) => SkillLink | undefined;
};

/** A round's questions, one at a time, then what `end` makes of it. */
export function Round({
  again = false,
  kind,
  length = ROUND_LENGTH,
  before = 0,
  fixedLevel = false,
  skill,
  unit,
  topLevelOf,
  templates,
  anotherWay,
  library,
  reviewLink,
  studentId,
  studentName,
  end,
}: {
  /** Not the screen's first round: the focus starts on its first question. */
  again?: boolean;
  kind: RoundKind;
  /** The round's questions, those answered before included. */
  length?: number;
  /** Its questions answered before, when it was left and opened again. */
  before?: number;
  /** Every question at the skill's top level, however the answers go. */
  fixedLevel?: boolean;
  skill: SkillPlace;
  unit: UnitBundle;
  topLevelOf: (skill: string) => Level;
  templates: readonly ItemTemplate[];
  /** The skill's second explanation, if it has one. */
  anotherWay?: Block[];
  library: PracticeSubject["misconceptions"];
  reviewLink: (id: string) => SkillLink | undefined;
  studentId: string;
  studentName: string;
  /** The round's end: how it went, and the way on. */
  end: (ended: RoundEnd) => ReactNode;
}) {
  const top = topLevel(templates);
  const [state, setState] = useState<RoundState>();
  const [saving, setSaving] = useState(false);
  const [unsaved, setUnsaved] = useState<Attempt>();
  // Shown by the nearest error page: a question that can't be made is a
  // broken template, which the build should have caught.
  const [failure, setFailure] = useState<{ error: unknown }>();

  const newQuestion = (level: Level, had: readonly Question[]): Question => ({
    item: chooseItem(
      templates,
      level,
      had.map((q) => q.item),
      randomSeed,
    ),
    key: crypto.randomUUID(),
    state: NEW_QUESTION,
  });

  // The level the student reached in the skill, from the attempts saved.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let attempts: Attempt[] = [];
      try {
        attempts = await savedAnswers(await getStore(), studentId, "all");
      } catch {
        // The phone's storage can't be read now: practice still works,
        // from level 1, and saving each answer tells the student if it
        // fails.
      }
      if (cancelled) return;
      try {
        const level = fixedLevel
          ? { level: top, run: 0 }
          : levelFromAttempts(attempts, skill, top);
        setState({
          level,
          questions: [newQuestion(level.level, [])],
          outcomes: [],
          attempts,
          suggested: [],
        });
      } catch (error) {
        setFailure({ error });
      }
    })();
    return () => {
      cancelled = true;
    };
    // Read once, when the round starts: the round keeps its own level after.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failure) throw failure.error;
  if (state === undefined) return <Loading />;

  if (state.finished) {
    return end({ outcomes: state.outcomes, ...state.finished });
  }

  const question = state.questions.at(-1)!;
  const template = templates.find((t) => t.id === question.item.templateId)!;
  const ended = questionOutcome(question.state) !== undefined;
  const isLast = before + state.outcomes.length >= length;
  const content: RoundContent = {
    skill,
    top,
    fixedLevel,
    library,
    reviewLink,
  };

  async function save(attempt: Attempt) {
    setSaving(true);
    setUnsaved(undefined);
    try {
      await addAnswer(await getStore(), attempt);
    } catch {
      setUnsaved(attempt);
      setSaving(false);
      return;
    }
    setSaving(false);
    setState((current) => current && afterSaved(current, attempt, content));
  }

  function answer(given: Answer) {
    void save(
      attemptFor({
        id: crypto.randomUUID(),
        studentId,
        kind,
        skill,
        contentVersion: unit.contentVersion,
        item: question.item,
        itemKey: question.key,
        tryNumber: question.state.tryNumber,
        hintsBefore: question.state.hints,
        answer: given,
        checked: checkAnswer(template, question.item.numbers, given),
        answeredAt: new Date().toISOString(),
      }),
    );
  }

  function askHint() {
    setState(
      (current) =>
        current && {
          ...current,
          questions: current.questions.map((q, i, all) =>
            i === all.length - 1 ? { ...q, state: withHint(q.state) } : q,
          ),
        },
    );
  }

  /**
   * Ends the round. Whether it made the skill mastered, and what comes next,
   * are worked out from the answers saved by now, not from those the round
   * started with: another tab, or a sync, may have added some since.
   */
  async function finish(questions: readonly Question[]) {
    let saved: readonly Attempt[] = [];
    try {
      saved = await savedAnswers(await getStore(), studentId, "all");
    } catch {
      // The phone's storage can't be read now: the round ends as usual,
      // without saying what it can't know.
    }
    const round = new Set(questions.map(({ key }) => key));
    const finished = {
      mastered: masteredByRound(unit, saved, topLevelOf, skill.skill, round),
      saved,
      at: Date.now(),
    };
    setState((current) => current && { ...current, finished });
  }

  function next() {
    if (state === undefined) return;
    if (isLast) {
      void finish(state.questions);
      return;
    }
    try {
      const following = newQuestion(state.level.level, state.questions);
      setState({ ...state, questions: [...state.questions, following] });
    } catch (error) {
      setFailure({ error });
    }
  }

  const number = before + state.questions.length;
  return (
    // Compact, so the question, the keypad and the check button fit on a
    // small phone's screen without scrolling.
    <section aria-labelledby="question" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        {/* The hint button shares the question number's row, so it costs
            the keypad no room. */}
        <div className="flex min-h-8 items-center justify-between gap-2">
          <p className="flex gap-1 text-sm text-muted-foreground">
            {text.question}
            <NumberText value={number} />
            {text.of}
            <NumberText value={length} />
          </p>
          {!unsaved && canAskHint(question.state) && (
            <HintButton
              first={question.state.hints === 0}
              // An answer being saved recorded the hints seen before it, so
              // none comes in between.
              disabled={saving}
              onClick={askHint}
            />
          )}
        </div>
        <QuestionText
          // Focus moves to each new question, and to the second try, but not
          // to the screen's first question, where it stays on the title.
          focus={
            again || state.questions.length > 1 || question.state.tryNumber > 1
          }
          id="question"
          item={question.item}
          focusKey={`${question.key}-${question.state.tryNumber}`}
        />
        <Hints
          hints={shownHints(template, question.item.numbers, question.state)}
        />
        {/* Right under the question, where it takes no space while empty. */}
        <Shown
          question={question}
          number={number}
          template={template}
          studentName={studentName}
        />
      </div>
      {questionOutcome(question.state) === "wrong" && (
        <Solution steps={workedSolution(template, question.item.numbers)} />
      )}
      {offersAnotherWay(
        question.state,
        question.item.level,
        anotherWay !== undefined,
      ) && <AnotherWay blocks={anotherWay ?? []} />}
      {question.review?.map((review) => (
        <ReviewSuggestion key={review.href} review={review} />
      ))}
      {unsaved ? (
        <SaveFailed saving={saving} onRetry={() => void save(unsaved)} />
      ) : ended ? (
        <NextButton onClick={next}>
          {isLast ? text.finish : text.next}
        </NextButton>
      ) : (
        <AnswerForm
          // A fresh form for each try: nothing typed, nothing chosen.
          key={`${question.key}-${question.state.tryNumber}`}
          item={question.item}
          saving={saving}
          submit={text.check}
          onAnswer={answer}
        />
      )}
    </section>
  );
}

/**
 * The round after an answer was saved: a second try after a first wrong
 * answer; otherwise the question ends, the level steps, and a review is
 * suggested if a misconception repeated.
 */
function afterSaved(
  state: RoundState,
  attempt: Attempt,
  { skill, top, fixedLevel, library, reviewLink }: RoundContent,
): RoundState {
  const questions = state.questions.slice(0, -1);
  const question = state.questions.at(-1)!;
  const checked: Checked = {
    correct: attempt.correct,
    ...(attempt.misconceptionId !== null && {
      misconception: { id: attempt.misconceptionId },
    }),
  };
  const answered = { ...question, state: afterAnswer(question.state, checked) };
  const attempts = [...state.attempts, attempt];
  const outcome = questionOutcome(answered.state);
  if (outcome === undefined) {
    return { ...state, questions: [...questions, answered], attempts };
  }

  const suggestion = reviewSuggestion({
    attempts,
    skill,
    itemKey: question.key,
    library,
    suggested: state.suggested,
  });
  const review = suggestion?.skills.flatMap((id) => reviewLink(id) ?? []);
  return {
    ...state,
    level: fixedLevel ? state.level : afterItem(state.level, outcome, top),
    questions: [...questions, { ...answered, review }],
    outcomes: [...state.outcomes, outcome],
    attempts,
    suggested: [...state.suggested, ...(suggestion?.misconceptions ?? [])],
  };
}

/**
 * What the last answer showed, announced without moving the focus: the
 * message of the misconception a wrong answer shows, then "try again" or
 * the right answer. Praise and "try again" take turns by the question's
 * number, so they change from one question to the next; one text of each
 * calls the student by name.
 */
function Shown({
  question,
  number,
  template,
  studentName,
}: {
  question: Question;
  /** The question's number in the round, from 1. */
  number: number;
  template: ItemTemplate;
  studentName: string;
}) {
  const { shown } = question.state;
  const message =
    shown?.kind === "right"
      ? undefined
      : misconceptionMessage(
          template,
          question.item.numbers,
          shown?.misconception,
        );
  return (
    <div role="status" className="flex flex-col gap-1 font-medium">
      {shown?.kind === "right" && (
        <p className="text-green-700 dark:text-green-400">
          {withName(
            inTurn(
              // By the try the answer came on: a right first answer after a
              // hint is helped, not right on the second try.
              question.state.tryNumber === 1
                ? text.right.firstTry
                : text.right.secondTry,
              number,
            ),
            studentName,
          )}
        </p>
      )}
      {message && (
        <div>
          <ItemTextView text={message} />
        </div>
      )}
      {shown?.kind === "try-again" && (
        <p>{withName(inTurn(text.tryAgain, number), studentName)}</p>
      )}
      {shown?.kind === "wrong" && (
        <p className="flex flex-wrap items-center gap-2">
          {text.wrong}
          {/* One child: an answer's words and expressions are several
              elements, and each would become a column of the line. */}
          <span>
            <RightAnswer template={template} item={question.item} />
          </span>
        </p>
      )}
    </div>
  );
}

/** The hints the student asked for; each new one takes the focus. */
function Hints({ hints }: { hints: ItemText[] }) {
  if (hints.length === 0) return null;
  return (
    <ol className="flex flex-col gap-2">
      {hints.map((hint, i) => (
        <Hint key={i} number={i + 1} hint={hint} />
      ))}
    </ol>
  );
}

function Hint({ number, hint }: { number: number; hint: ItemText }) {
  const ref = useRef<HTMLLIElement>(null);
  // Shown when it's asked for, so the focus moves to it at once, before the
  // button that asked for it can disappear.
  useEffect(() => ref.current?.focus(), []);
  return (
    <li
      ref={ref}
      tabIndex={-1}
      className="rounded-lg bg-muted p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <strong className="me-1 inline-flex gap-1">
        {text.hint.label}
        <span>
          <NumberText value={number} />
          {text.hint.afterNumber}
        </span>
      </strong>
      <ItemTextView text={hint} />
    </li>
  );
}

function HintButton({
  first,
  disabled,
  onClick,
}: {
  /** No hint was shown yet. */
  first: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={onClick}
    >
      {first ? text.hint.ask : text.hint.another}
    </Button>
  );
}

/** The worked solution, step by step, after a second wrong answer. */
function Solution({ steps }: { steps: ItemText[] }) {
  return (
    <section aria-labelledby="solution" className="flex flex-col gap-2">
      <h3 id="solution" className="font-bold">
        {text.solution}
      </h3>
      <ol className="flex list-[arabic-indic] flex-col gap-1 ps-6 leading-loose">
        {steps.map((step, i) => (
          <li key={i}>
            <ItemTextView text={step} />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The skill's second explanation, opened in place, so the round goes on. */
function AnotherWay({ blocks }: { blocks: Block[] }) {
  return (
    <details className="rounded-xl border p-4">
      <summary className="cursor-pointer font-medium">
        {text.anotherWay}
      </summary>
      <div className="mt-3 flex flex-col gap-4 leading-loose">
        <LessonBlocks blocks={blocks} />
      </div>
    </details>
  );
}

/** A review of an earlier skill, suggested and never forced. */
function ReviewSuggestion({ review }: { review: SkillLink }) {
  const { before, after, go } = text.suggestReview;
  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4">
      <p>
        {before}
        {review.title}
        {after}
      </p>
      <Button asChild variant="outline" className="self-start">
        <a href={review.href}>{go}</a>
      </Button>
    </div>
  );
}

/** The right answer to an item, drawn like the student would have given it. */
function RightAnswer({
  template,
  item,
}: {
  template: ItemTemplate;
  item: Item;
}) {
  const answer: Answer = template.answerOf(item.numbers);
  switch (item.kind) {
    case "number":
      return <NumberText value={answer as number} />;
    case "compare":
      return <CompareSignText sign={answer as CompareSign} />;
    case "true-false":
      return answer ? text.true : text.false;
    case "choice": {
      const option = item.options?.find((o) => o.index === answer);
      return option ? <LessonLine line={option.text} /> : null;
    }
  }
}

/** The way on after a question ends; the focus moves to it. */
function NextButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <Button ref={ref} size="lg" className="h-12 text-base" onClick={onClick}>
      {children}
    </Button>
  );
}

/**
 * The end of the round: how it went, and where to go next, back to the
 * skill it was a review for, if it was one. If the round made the skill
 * mastered, that takes the place of the line on how it went, and the next
 * step in the unit follows.
 */
function Summary({
  clean,
  mastered,
  studentName,
  lesson,
  backTo,
  onAgain,
}: {
  clean: number;
  /** The skill, if this round made it mastered, and what comes next. */
  mastered?: {
    title: string;
    unit: UnitBundle;
    suggestion: Suggestion | undefined;
  };
  studentName: string;
  lesson: string;
  backTo?: SkillLink;
  onAgain: () => void;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  // A round's answers go to the server as soon as it ends.
  useEffect(() => requestSync(), []);
  return (
    <section aria-labelledby="summary" className="flex flex-col gap-4">
      <h2
        id="summary"
        ref={ref}
        tabIndex={-1}
        className="text-xl font-bold outline-none"
      >
        {text.summary.title}
      </h2>
      <p className="flex flex-wrap gap-1">
        {text.summary.firstTry}
        <NumberText value={clean} />
        {text.of}
        <NumberText value={ROUND_LENGTH} />
      </p>
      {mastered ? (
        <p className="text-lg font-bold text-green-700 dark:text-green-400">
          {withName(text.summary.mastered.before, studentName)}
          {mastered.title}
          {text.summary.mastered.after}
        </p>
      ) : (
        <p className="font-medium">
          {withName(text.summary.verdict[roundVerdict(clean)], studentName)}
        </p>
      )}
      {/* After a review, the way on is back to the skill it was for. */}
      {mastered && !backTo && (
        <NextStep unit={mastered.unit} suggestion={mastered.suggestion} />
      )}
      <div className="flex flex-col gap-3">
        <Button
          size="lg"
          // The next step comes first, once the skill is mastered.
          variant={mastered ? "outline" : "default"}
          className="h-12 text-base"
          onClick={onAgain}
        >
          {text.summary.again}
        </Button>
        {backTo && <BackToButton backTo={backTo} />}
        <Button asChild size="lg" variant="outline" className="h-12 text-base">
          <a href={lesson}>{text.summary.backToLesson}</a>
        </Button>
      </div>
    </section>
  );
}

/**
 * Back to the skill a suggested review was for, or to the subject from a
 * skill's review: "العودة إلى «…»".
 */
export function BackToButton({ backTo }: { backTo: SkillLink }) {
  const { before, after } = text.backTo;
  return (
    <Button asChild size="lg" variant="outline" className="h-12 text-base">
      <a href={backTo.href}>
        {before}
        {backTo.title}
        {after}
      </a>
    </Button>
  );
}
