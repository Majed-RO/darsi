"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { randomSeed } from "@/client/random-seed";
import { addAnswer, getStore, studentAnswers } from "@/client/store";
import { type Answer, COMPARE_SIGNS, type CompareSign } from "@/domain/answer";
import { type Attempt, attemptSchema } from "@/domain/attempt";
import type { UnitBundle } from "@/domain/content";
import {
  checkAnswer,
  type Item,
  type ItemTemplate,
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
  outcomeOf,
  ROUND_LENGTH,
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
import { AnswerKeypad } from "@/ui/answer-keypad";
import { BusyButton } from "@/ui/busy-button";
import { Button } from "@/ui/button";
import { LessonLine } from "@/ui/lesson-content";
import { Loading } from "@/ui/loading";
import { MathText } from "@/ui/math-text";
import { NumberText } from "@/ui/number-text";

import { BackLink, ScreenTitle } from "./screen-parts";

// A round of practice on one skill (domain/practice-round.ts): 5 questions,
// each answered on the keypad or with buttons, with a second try after a
// wrong answer. Every answer is saved on the phone at once, as an attempt in
// the student's queue, before the student sees whether it was right, so
// nothing answered is lost if they leave. The level the round starts at is
// worked out from the attempts already saved.

const text = ar.practice.round;

export function PracticeRoundScreen({
  subject,
  unit,
  skill,
  templates,
  studentId,
}: {
  subject: PracticeSubject;
  unit: UnitBundle;
  skill: UnitBundle["skills"][number];
  /** The skill's item templates: at least one, as the build requires. */
  templates: readonly ItemTemplate[];
  studentId: string;
}) {
  const [round, setRound] = useState(0);
  const lesson = hashOf({
    kind: "lesson",
    place: subject.place,
    unit: unit.unit,
    skill: skill.id,
  });
  return (
    <>
      <BackLink href={lesson}>{skill.title}</BackLink>
      <ScreenTitle>{skill.title}</ScreenTitle>
      <Round
        // Another round starts afresh, from the attempts saved so far.
        key={round}
        again={round > 0}
        skill={{ ...subject.place, unit: unit.unit, skill: skill.id }}
        contentVersion={unit.contentVersion}
        templates={templates}
        studentId={studentId}
        lesson={lesson}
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
  tryNumber: number;
  /** What the student's last answer showed: a second try, or how it ended. */
  shown?: "try-again" | Outcome;
};

type RoundState = {
  level: LevelState;
  /** The questions so far: the last one is the current one. */
  questions: Question[];
  outcomes: Outcome[];
  finished: boolean;
};

function Round({
  again,
  skill,
  contentVersion,
  templates,
  studentId,
  lesson,
  onAgain,
}: {
  /** Not the screen's first round: the focus starts on its first question. */
  again: boolean;
  skill: SkillPlace;
  contentVersion: string;
  templates: readonly ItemTemplate[];
  studentId: string;
  lesson: string;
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
    tryNumber: 1,
  });

  // The level the student reached in the skill, from the attempts saved.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let level = levelFromAttempts([], skill, top);
      try {
        const saved = await studentAnswers(await getStore(), studentId);
        const attempts = saved.flatMap((record) => {
          const parsed = attemptSchema.safeParse(record);
          return parsed.success ? [parsed.data] : [];
        });
        level = levelFromAttempts(attempts, skill, top);
      } catch {
        // The phone's storage can't be read now: practice still works,
        // from level 1, and saving each answer tells the student if it
        // fails.
      }
      if (cancelled) return;
      try {
        setState({
          level,
          questions: [newQuestion(level.level, [])],
          outcomes: [],
          finished: false,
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
        lesson={lesson}
        onAgain={onAgain}
      />
    );
  }

  const question = state.questions.at(-1)!;
  const template = templates.find((t) => t.id === question.item.templateId)!;
  const ended = question.shown !== undefined && question.shown !== "try-again";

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
    setState((current) => current && afterAnswer(current, attempt, top));
  }

  function answer(given: Answer) {
    void save(
      attemptFor({
        id: crypto.randomUUID(),
        studentId,
        skill,
        contentVersion,
        item: question.item,
        itemKey: question.key,
        tryNumber: question.tryNumber,
        hintsBefore: 0,
        answer: given,
        checked: checkAnswer(template, question.item.numbers, given),
        answeredAt: new Date().toISOString(),
      }),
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
        <p className="flex gap-1 text-sm text-muted-foreground">
          {text.question}
          <NumberText value={number} />
          {text.of}
          <NumberText value={ROUND_LENGTH} />
        </p>
        <QuestionText
          // Focus moves to each new question, and to the second try, but not
          // to the screen's first question, where it stays on the title.
          focus={again || number > 1 || question.tryNumber > 1}
          id="question"
          focusKey={`${question.key}-${question.tryNumber}`}
        >
          <LessonLine line={question.item.question} />
        </QuestionText>
        {/* Right under the question, where it takes no space while empty. */}
        <Shown question={question} number={number} template={template} />
      </div>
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
          key={`${question.key}-${question.tryNumber}`}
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
 * answer, otherwise the question ends and the level steps.
 */
function afterAnswer(
  state: RoundState,
  attempt: Attempt,
  top: Level,
): RoundState {
  const questions = state.questions.slice(0, -1);
  const question = state.questions.at(-1)!;
  const outcome = outcomeOf([attempt]);
  if (outcome === undefined) {
    return {
      ...state,
      questions: [
        ...questions,
        { ...question, tryNumber: question.tryNumber + 1, shown: "try-again" },
      ],
    };
  }
  return {
    ...state,
    level: afterItem(state.level, outcome, top),
    questions: [...questions, { ...question, shown: outcome }],
    outcomes: [...state.outcomes, outcome],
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
 * What the last answer showed, announced without moving the focus. Praise
 * and "try again" take turns by the question's number, so they change from
 * one question to the next.
 */
function Shown({
  question,
  number,
  template,
}: {
  question: Question;
  /** The question's number in the round, from 1. */
  number: number;
  template: ItemTemplate;
}) {
  const { shown } = question;
  return (
    <div role="status" className="font-medium">
      {(shown === "clean" || shown === "helped") && (
        <p className="text-green-700 dark:text-green-400">
          {inTurn(
            shown === "clean" ? text.right.firstTry : text.right.secondTry,
            number,
          )}
        </p>
      )}
      {shown === "try-again" && <p>{inTurn(text.tryAgain, number)}</p>}
      {shown === "wrong" && (
        <p className="flex flex-wrap items-center gap-2">
          {text.wrong}
          <RightAnswer template={template} item={question.item} />
        </p>
      )}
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

/** The end of the round: how it went, and where to go next. */
function Summary({
  clean,
  lesson,
  onAgain,
}: {
  clean: number;
  lesson: string;
  onAgain: () => void;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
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
      <p className="font-medium">{text.summary.verdict[roundVerdict(clean)]}</p>
      <div className="flex flex-col gap-3">
        <Button size="lg" className="h-12 text-base" onClick={onAgain}>
          {text.summary.again}
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 text-base">
          <a href={lesson}>{text.summary.backToLesson}</a>
        </Button>
      </div>
    </section>
  );
}
