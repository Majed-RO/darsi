"use client";

import { cn } from "cn";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { type Answer, COMPARE_SIGNS, type CompareSign } from "@/domain/answer";
import type { Item } from "@/domain/item";
import { mathToSource } from "@/domain/math-expression";
import {
  NOTHING_TYPED,
  type TypedNumber,
  typedValue,
} from "@/domain/typed-number";
import { ar } from "@/messages/ar";
import { AnswerKeypad } from "@/ui/answer-keypad";
import { BusyButton } from "@/ui/busy-button";
import { LessonLine } from "@/ui/lesson-content";
import { MathText } from "@/ui/math-text";
import { NumberLineDrawing } from "@/ui/number-line";

// A question and its answer, as practice rounds and the starting point show
// them.

const text = ar.practice.round;

/** The question, with its number line if it has one. */
export function QuestionText({
  id,
  item,
  focus,
  focusKey,
}: {
  id: string;
  item: Item;
  focus: boolean;
  /** Changes for each question and try. */
  focusKey: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus, focusKey]);
  const { line, numberLine } = item.question;
  return (
    <>
      <h2
        id={id}
        ref={ref}
        tabIndex={-1}
        className="text-xl leading-loose font-bold outline-none"
      >
        <LessonLine line={line} />
      </h2>
      {numberLine && <NumberLineDrawing line={numberLine} />}
    </>
  );
}

/**
 * The student's answer: a number on the keypad, or one of the buttons, then
 * the button that sends it.
 */
export function AnswerForm({
  item,
  saving,
  submit,
  other,
  onAnswer,
}: {
  item: Item;
  saving: boolean;
  /** The text of the button that sends the answer. */
  submit: string;
  /** Another button beside it. */
  other?: ReactNode;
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
              className={cn(
                "flex min-h-12 items-center justify-center rounded-lg border-2 bg-background px-4 py-2 font-medium transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground",
                hasLongOption(item) ? "text-base" : "text-xl",
              )}
            >
              {/* One child: a sentence's words and expressions are several
                  elements, and each would become a column of the button. */}
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-3">
        <BusyButton
          type="submit"
          size="lg"
          className="h-12 flex-1 text-base"
          busy={saving}
          disabled={given === undefined}
        >
          {submit}
        </BusyButton>
        {other}
      </div>
    </form>
  );
}

/** About as many characters as one line of a button holds in large text. */
const ONE_LINE = 30;

/**
 * Whether one of a choice's options is a sentence too long for one line.
 * All of them are then drawn at the size of the hints and messages, so none
 * looks more important than the others. Options that are only numbers and
 * expressions stay large, however long.
 */
export function hasLongOption(item: Item): boolean {
  return (item.options ?? []).some(({ text: line }) => {
    const written = line
      .flatMap((part) => (part.type === "strong" ? part.children : [part]))
      .map((part) =>
        part.type === "math"
          ? { words: false, length: mathToSource(part.tokens).length }
          : { words: /\p{L}/u.test(part.text), length: part.text.length },
      );
    return (
      written.some((part) => part.words) &&
      written.reduce((total, part) => total + part.length, 0) > ONE_LINE
    );
  });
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

export function CompareSignText({ sign }: { sign: CompareSign }) {
  return <MathText tokens={[{ type: "operator", operator: sign }]} />;
}

/** Shown when the phone couldn't save an answer, with a way to try again. */
export function SaveFailed({
  saving,
  onRetry,
}: {
  saving: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p role="alert" className="text-destructive">
        {text.saveFailed}
      </p>
      <BusyButton busy={saving} onClick={onRetry}>
        {text.retrySave}
      </BusyButton>
    </div>
  );
}
