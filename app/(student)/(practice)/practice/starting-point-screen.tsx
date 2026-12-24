"use client";

import { cn } from "cn";
import { useEffect, useRef, useState } from "react";

import { isInstalledApp } from "@/client/installed-app";
import { randomSeed } from "@/client/random-seed";
import { addAnswer, getStore } from "@/client/store";
import { requestSync } from "@/client/sync";
import { savedAnswers } from "@/client/use-saved-answers";
import { DIDNT_KNOW, type Given } from "@/domain/answer";
import type { Attempt } from "@/domain/attempt";
import type { UnitBundle } from "@/domain/content";
import {
  type Diagnostic,
  diagnosticAttempt,
  diagnosticItem,
  diagnosticOf,
} from "@/domain/diagnostic";
import type { Item, ItemTemplate } from "@/domain/item";
import { hashOf } from "@/domain/practice-address";
import type { PracticeSubject } from "@/domain/practice-content";
import { ar } from "@/messages/ar";
import { withName } from "@/messages/with-name";
import { Button } from "@/ui/button";
import { NumberText } from "@/ui/number-text";

import { useWayToInstall } from "./install-darsi";
import { AnswerForm, QuestionText, SaveFailed } from "./question-parts";
import { BackLink, ScreenTitle } from "./screen-parts";

// A unit's starting point: its diagnostic (domain/diagnostic.ts), which finds
// where the student should start. A welcome comes first, until a question is
// answered; then one question after another, each answered once, with no hint
// and nothing about whether it was right; then where to start.
//
// Every answer is saved on the phone before the next question shows, and the
// saved answers alone say what comes next, so a student who leaves goes on
// from the same place.

const text = ar.practice.startingPoint;

/** A second tap this soon after a question appears was meant for the last. */
const DOUBLE_TAP_MS = 400;

type StartingPointProps = {
  subject: PracticeSubject;
  /** A unit that has a diagnostic. */
  unit: UnitBundle;
  /** A skill's item templates: at least one, as the build requires. */
  templatesOf: (skill: string) => readonly ItemTemplate[] | undefined;
  studentId: string;
  /** The student's name as the teacher typed it, for the welcome. */
  studentName: string;
  /** The student's diagnostic answers so far. */
  attempts: readonly Attempt[];
};

export function StartingPointScreen(props: StartingPointProps) {
  const { subject, unit, studentName, attempts } = props;
  const [begun, setBegun] = useState(false);
  if (!begun && diagnosticOf(unit, attempts).answered === 0) {
    return (
      <Welcome
        subject={subject}
        studentName={studentName}
        onBegin={() => setBegun(true)}
      />
    );
  }
  return (
    <>
      <BackLink href={hashOf({ kind: "subject", place: subject.place })}>
        {subject.title}
      </BackLink>
      <ScreenTitle>{text.title}</ScreenTitle>
      <Questions {...props} />
    </>
  );
}

/** What Darsi gives the student, and what's coming, before any question. */
function Welcome({
  subject,
  studentName,
  onBegin,
}: {
  subject: PracticeSubject;
  studentName: string;
  onBegin: () => void;
}) {
  const { title, lines, about, begin, browse } = text.welcome;
  return (
    <>
      <BackLink href={hashOf({ kind: "subjects" })}>
        {ar.practice.subjects.title}
      </BackLink>
      <ScreenTitle>{withName(title, studentName)}</ScreenTitle>
      <ul className="flex list-disc flex-col gap-2 ps-5 leading-relaxed">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="rounded-lg bg-muted p-3 leading-relaxed">
        <strong className="me-1">{text.title}</strong>
        {about}
      </p>
      <Button size="lg" className="h-12 text-base" onClick={onBegin}>
        {begin}
      </Button>
      <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
        <a
          href={hashOf({ kind: "subject", place: subject.place })}
          className="underline underline-offset-4"
        >
          {browse}
        </a>
        <a
          href={hashOf({ kind: "guide" })}
          className="underline underline-offset-4"
        >
          {ar.practice.guide.title}
        </a>
      </div>
    </>
  );
}

type Question = {
  skill: string;
  template: ItemTemplate;
  item: Item;
  key: string;
};

/** Where the student's answers so far lead. */
type Progress = {
  diagnostic: Diagnostic;
  /** Undefined once there's nothing left to ask. */
  question?: Question;
};

function Questions({
  subject,
  unit,
  templatesOf,
  studentId,
  attempts: saved,
}: StartingPointProps) {
  // Worked out again after each answer given here, not whenever the phone's
  // answers change, so a question never changes under the student's fingers.
  // An error here is a broken template, which the build should have caught:
  // the nearest error page shows it.
  const [progress, setProgress] = useState(() =>
    progressFrom(unit, templatesOf, saved),
  );
  const { diagnostic, question } = progress;
  const [openedOn] = useState(question?.key);
  const [saving, setSaving] = useState(false);
  const [unsaved, setUnsaved] = useState<Attempt>();

  if (question === undefined) {
    return <Result subject={subject} unit={unit} diagnostic={diagnostic} />;
  }

  async function save(attempt: Attempt) {
    setSaving(true);
    let attempts: Attempt[];
    try {
      const store = await getStore();
      await addAnswer(store, attempt);
      // Read back with those another tab saved, or a sync brought from
      // another phone, since the screen opened: they count too.
      attempts = await savedAnswers(store, studentId, "diagnostic");
    } catch {
      // Saving the same answer again is safe, if only the reading failed.
      setUnsaved(attempt);
      setSaving(false);
      return;
    }
    setSaving(false);
    setUnsaved(undefined);
    setProgress(() => progressFrom(unit, templatesOf, attempts));
  }

  function answer({ skill, template, item, key }: Question, given: Given) {
    void save(
      diagnosticAttempt({
        id: crypto.randomUUID(),
        studentId,
        unit,
        skill,
        template,
        item,
        itemKey: key,
        given,
        answeredAt: new Date().toISOString(),
      }),
    );
  }

  return (
    // As compact as a practice round, to fit a small phone's screen.
    <section aria-labelledby="question" className="flex flex-col gap-4">
      {/* Two questions in a row can have the same words, with only the point
          on their number line moved, and nothing says that the last answer
          was received. So each new question slides in, under a number that
          stands out: otherwise it looks as if "next" did nothing. */}
      <div
        // Not the form's key: two siblings with one key confuse React.
        key={`question-${question.key}`}
        className={cn(
          "flex flex-col gap-1",
          question.key !== openedOn &&
            "motion-safe:animate-in motion-safe:duration-300 motion-safe:slide-in-from-bottom-8",
        )}
      >
        <p className="flex min-h-8 items-center gap-1 self-start rounded-full bg-muted px-3 text-sm font-medium">
          {text.question}
          <NumberText value={diagnostic.answered + 1} />
        </p>
        <QuestionText
          id="question"
          item={question.item}
          // The focus moves to each new question, but stays on the title when
          // the screen opens.
          focus={question.key !== openedOn}
          focusKey={question.key}
        />
      </div>
      {unsaved ? (
        <SaveFailed saving={saving} onRetry={() => void save(unsaved)} />
      ) : (
        <AnswerForm
          key={question.key}
          item={question.item}
          saving={saving}
          submit={text.next}
          other={
            <DidntKnowButton
              disabled={saving}
              onClick={() => answer(question, DIDNT_KNOW)}
            />
          }
          onAnswer={(given) => answer(question, given)}
        />
      )}
    </section>
  );
}

function progressFrom(
  unit: UnitBundle,
  templatesOf: StartingPointProps["templatesOf"],
  attempts: readonly Attempt[],
): Progress {
  const diagnostic = diagnosticOf(unit, attempts);
  const skill = diagnostic.next;
  if (skill === undefined) return { diagnostic };
  const templates = templatesOf(skill) ?? [];
  const item = diagnosticItem(unit, skill, templates, attempts, randomSeed);
  const template = templates.find((t) => t.id === item.templateId)!;
  const key = crypto.randomUUID();
  return { diagnostic, question: { skill, template, item, key } };
}

/**
 * "I don't know yet": an answer of its own, so nobody has to guess. It sends
 * at once, so the second tap of a double tap, which lands on the next
 * question's button, is ignored.
 */
function DidntKnowButton({
  disabled,
  onClick,
}: {
  disabled: boolean;
  onClick: () => void;
}) {
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);
  return (
    <Button
      type="button"
      size="lg"
      variant="outline"
      className="h-12 flex-1 text-base"
      disabled={disabled}
      onClick={() => {
        if (performance.now() - shownAt.current >= DOUBLE_TAP_MS) onClick();
      }}
    >
      {text.didntKnow}
    </Button>
  );
}

/**
 * The end: what the student showed they know, and where to start. Nothing
 * counts the answers or names what went wrong.
 */
function Result({
  subject,
  unit,
  diagnostic: { results, start },
}: {
  subject: PracticeSubject;
  unit: UnitBundle;
  diagnostic: Diagnostic;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  // The answers go to the server at once, as a round's do.
  useEffect(() => requestSync(), []);

  const { place } = subject;
  const passed = unit.skills.filter(({ id }) => results.get(id) === "passed");
  const first = unit.skills.find(({ id }) => id === start);
  return (
    <section aria-labelledby="result" className="flex flex-col gap-4">
      <h2
        id="result"
        ref={ref}
        tabIndex={-1}
        className="text-xl leading-relaxed font-bold outline-none"
      >
        {first ? text.result.thanks : text.result.allRight}
      </h2>
      {first && passed.length > 0 && (
        <div className="flex flex-col gap-2">
          <p id="passed">
            {passed.length === 1
              ? text.result.passed.one
              : text.result.passed.several}
          </p>
          <ul
            aria-labelledby="passed"
            className="flex list-disc flex-col gap-1 ps-5"
          >
            {passed.map(({ id, title }) => (
              <li key={id}>{title}</li>
            ))}
          </ul>
        </div>
      )}
      <Button
        asChild
        size="lg"
        // A long title takes a second line instead of leaving the screen.
        className="h-auto min-h-12 py-2 text-center text-base whitespace-normal"
      >
        {first ? (
          <a
            href={hashOf({
              kind: "lesson",
              place,
              unit: unit.unit,
              skill: first.id,
            })}
          >
            {text.result.start.before}
            {first.title}
            {text.result.start.after}
          </a>
        ) : (
          <a href={hashOf({ kind: "subject", place })}>{text.result.lessons}</a>
        )}
      </Button>
      {/* The student now has a reason to come back. */}
      <InstallTip />
    </section>
  );
}

/** How to install Darsi on this device, unless it's open as an app already. */
function InstallTip() {
  const way = useWayToInstall();
  // Undefined on a computer whose browser doesn't offer to install it.
  if (way === undefined || isInstalledApp()) return null;
  return (
    <div className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
      {way}
    </div>
  );
}
