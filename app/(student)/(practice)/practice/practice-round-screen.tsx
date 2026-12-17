"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { randomSeed } from "@/client/random-seed";
import { addAnswer, getStore, studentAnswers } from "@/client/store";
import { requestSync } from "@/client/sync";
import { type Answer, COMPARE_SIGNS, type CompareSign } from "@/domain/answer";
import { type Attempt, attemptSchema } from "@/domain/attempt";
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
import {
  NOTHING_TYPED,
  type TypedNumber,
  typedValue,
} from "@/domain/typed-number";
import { ar } from "@/messages/ar";
import { inTurn } from "@/messages/in-turn";
import { withName } from "@/messages/with-name";
import { AnswerKeypad } from "@/ui/answer-keypad";
import { BusyButton } from "@/ui/busy-button";
import { Button } from "@/ui/button";
import { ItemTextView, LessonBlocks, LessonLine } from "@/ui/lesson-content";
import { Loading } from "@/ui/loading";
import { MathText } from "@/ui/math-text";
import { NumberLineDrawing } from "@/ui/number-line";
import { NumberText } from "@/ui/number-text";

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

const text = ar.practice.round;

/** A skill of the unit, and the address that opens it. */
type SkillLink = { title: string; href: string };

export function PracticeRoundScreen({
  subject,
  unit,
  skill,
  templates,
  studentId,
  studentName,
  reviewFor,
}: {
  subject: PracticeSubject;
  unit: UnitBundle;
  skill: UnitBundle["skills"][number];
  /** The skill's item templates: at least one, as the build requires. */
  templates: readonly ItemTemplate[];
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
        contentVersion={unit.contentVersion}
        templates={templates}
        anotherWay={skill.anotherWay}
        library={subject.misconceptions}
        reviewLink={reviewLink}
        studentId={studentId}
        studentName={studentName}
        lesson={lesson}
        backTo={
          reviewFor && {
            title: reviewFor.title,
            href: hashOf({ kind: "practice", ...onSkill, skill: reviewFor.id }),
          }
        }
        onAgain={() => setRound((r) => r + 1)}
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

type RoundState = {
  level: LevelState;
  /** The questions so far: the last one is the current one. */
  questions: Question[];
  outcomes: Outcome[];
  finished: boolean;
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
  library: PracticeSubject["misconceptions"];
  reviewLink: (id: string) => SkillLink | undefined;
};

function Round({
  again,
  kind,
  skill,
  contentVersion,
  templates,
  anotherWay,
  library,
  reviewLink,
  studentId,
  studentName,
  lesson,
  backTo,
  onAgain,
}: {
  /** Not the screen's first round: the focus starts on its first question. */
  again: boolean;
  kind: RoundKind;
  skill: SkillPlace;
  contentVersion: string;
  templates: readonly ItemTemplate[];
  /** The skill's second explanation, if it has one. */
  anotherWay?: Block[];
  library: PracticeSubject["misconceptions"];
  reviewLink: (id: string) => SkillLink | undefined;
  studentId: string;
  studentName: string;
  lesson: string;
  /** The skill a suggested review leads back to. */
  backTo?: SkillLink;
  onAgain: () => void;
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
        const saved = await studentAnswers(await getStore(), studentId);
        attempts = saved.flatMap((record) => {
          const parsed = attemptSchema.safeParse(record);
          return parsed.success ? [parsed.data] : [];
        });
      } catch {
        // The phone's storage can't be read now: practice still works,
        // from level 1, and saving each answer tells the student if it
        // fails.
      }
      if (cancelled) return;
      try {
        const level = levelFromAttempts(attempts, skill, top);
        setState({
          level,
          questions: [newQuestion(level.level, [])],
          outcomes: [],
          finished: false,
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
    return (
      <Summary
        clean={cleanCount(state.outcomes)}
        studentName={studentName}
        lesson={lesson}
        backTo={backTo}
        onAgain={onAgain}
      />
    );
  }

  const question = state.questions.at(-1)!;
  const template = templates.find((t) => t.id === question.item.templateId)!;
  const ended = questionOutcome(question.state) !== undefined;
  const content: RoundContent = { skill, top, library, reviewLink };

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
        contentVersion,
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

  function next() {
    if (state === undefined) return;
    if (state.outcomes.length >= ROUND_LENGTH) {
      setState({ ...state, finished: true });
      return;
    }
    try {
      const following = newQuestion(state.level.level, state.questions);
      setState({ ...state, questions: [...state.questions, following] });
    } catch (error) {
      setFailure({ error });
    }
  }

  const number = state.questions.length;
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
            <NumberText value={ROUND_LENGTH} />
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
          focus={again || number > 1 || question.state.tryNumber > 1}
          id="question"
          focusKey={`${question.key}-${question.state.tryNumber}`}
        >
          <LessonLine line={question.item.question.line} />
        </QuestionText>
        {question.item.question.numberLine && (
          <NumberLineDrawing line={question.item.question.numberLine} />
        )}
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
        <div className="flex flex-col gap-3">
          <p role="alert" className="text-destructive">
            {text.saveFailed}
          </p>
          <BusyButton busy={saving} onClick={() => void save(unsaved)}>
            {text.retrySave}
          </BusyButton>
        </div>
      ) : ended ? (
        <NextButton onClick={next}>
          {state.outcomes.length >= ROUND_LENGTH ? text.finish : text.next}
        </NextButton>
      ) : (
        <AnswerForm
          // A fresh form for each try: nothing typed, nothing chosen.
          key={`${question.key}-${question.state.tryNumber}`}
          item={question.item}
          saving={saving}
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
  { skill, top, library, reviewLink }: RoundContent,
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
    level: afterItem(state.level, outcome, top),
    questions: [...questions, { ...answered, review }],
    outcomes: [...state.outcomes, outcome],
    attempts,
    suggested: [...state.suggested, ...(suggestion?.misconceptions ?? [])],
  };
}

function QuestionText({
  id,
  focus,
  focusKey,
  children,
}: {
  id: string;
  focus: boolean;
  /** Changes for each question and try. */
  focusKey: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus, focusKey]);
  return (
    <h2
      id={id}
      ref={ref}
      tabIndex={-1}
      className="text-xl leading-loose font-bold outline-none"
    >
      {children}
    </h2>
  );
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
          <RightAnswer template={template} item={question.item} />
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
        <NumberText value={number} />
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

function CompareSignText({ sign }: { sign: CompareSign }) {
  return <MathText tokens={[{ type: "operator", operator: sign }]} />;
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
 * The student's answer: a number on the keypad, or one of the buttons, then
 * "check".
 */
function AnswerForm({
  item,
  saving,
  onAnswer,
}: {
  item: Item;
  saving: boolean;
  onAnswer: (answer: Answer) => void;
}) {
  const [typed, setTyped] = useState<TypedNumber>(NOTHING_TYPED);
  const [chosen, setChosen] = useState<Answer>();
  const given = item.kind === "number" ? typedValue(typed) : chosen;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (given !== undefined && !saving) onAnswer(given);
      }}
    >
      {item.kind === "number" ? (
        <AnswerKeypad
          id="answer"
          value={typed}
          onChange={setTyped}
          disabled={saving}
        />
      ) : (
        <div
          role="group"
          aria-label={text.options}
          className="flex flex-col gap-3"
        >
          {choicesOf(item).map(({ value, label }) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={chosen === value}
              disabled={saving}
              onClick={() => setChosen(value)}
              className="flex min-h-12 items-center justify-center rounded-lg border-2 bg-background px-4 py-2 text-xl font-medium transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <BusyButton
        type="submit"
        size="lg"
        className="h-12 text-base"
        busy={saving}
        disabled={given === undefined}
      >
        {text.check}
      </BusyButton>
    </form>
  );
}

/** The buttons of a question answered by choosing, in the order shown. */
function choicesOf(item: Item): { value: Answer; label: ReactNode }[] {
  switch (item.kind) {
    case "choice":
      return (item.options ?? []).map((option) => ({
        value: option.index,
        label: <LessonLine line={option.text} />,
      }));
    case "compare":
      return COMPARE_SIGNS.map((sign) => ({
        value: sign,
        label: <CompareSignText sign={sign} />,
      }));
    case "true-false":
      return [
        { value: true, label: text.true },
        { value: false, label: text.false },
      ];
    case "number":
      return [];
  }
}

/**
 * The end of the round: how it went, and where to go next, back to the
 * skill it was a review for, if it was one.
 */
function Summary({
  clean,
  studentName,
  lesson,
  backTo,
  onAgain,
}: {
  clean: number;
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
      <p className="font-medium">
        {withName(text.summary.verdict[roundVerdict(clean)], studentName)}
      </p>
      <div className="flex flex-col gap-3">
        <Button size="lg" className="h-12 text-base" onClick={onAgain}>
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

/** Back to the skill a suggested review was for: "العودة إلى «…»". */
function BackToButton({ backTo }: { backTo: SkillLink }) {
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
