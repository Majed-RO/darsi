"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { getStore } from "@/client/store";
import { requestSync } from "@/client/sync";
import { savedAnswers } from "@/client/use-saved-answers";
import type { UnitBundle } from "@/domain/content";
import type { ItemTemplate, Level } from "@/domain/item";
import {
  type DueReview,
  progressIn,
  REVIEW_LENGTH,
  reviewDue,
  reviewResult,
} from "@/domain/mastery";
import { hashOf } from "@/domain/practice-address";
import type { PracticeSubject } from "@/domain/practice-content";
import { cleanCount } from "@/domain/practice-round";
import { ar } from "@/messages/ar";
import { withName } from "@/messages/with-name";
import { Button } from "@/ui/button";
import { Loading } from "@/ui/loading";

import { DueReviewLink } from "./due-review";
import { BackToButton, Round, type RoundEnd } from "./practice-round-screen";
import { BackLink, ScreenTitle, Tag } from "./screen-parts";

// The review of a skill, a week after it was mastered, or passed in the
// starting point (domain/mastery.ts, reviewDue): 2 questions at its top
// level, asked and helped with like any round's. One left after its first
// question goes on with the second.
//
// It ends without a score. If the skill is still known, the next review due
// is offered, so a student may do them all at once, before an exam say, or
// leave them for another day. If it isn't, practice is offered instead.

const text = ar.practice.review;

type Skill = UnitBundle["skills"][number];

export function ReviewScreen({
  subject,
  unit,
  skill,
  templates,
  topLevelOf,
  studentId,
  studentName,
  otherwise,
}: {
  subject: PracticeSubject;
  unit: UnitBundle;
  skill: Skill;
  templates: readonly ItemTemplate[];
  topLevelOf: (skill: string) => Level;
  studentId: string;
  studentName: string;
  /** Shown when this skill's review isn't due: finished, say, or too early. */
  otherwise: ReactNode;
}) {
  // Read once, when the screen opens: the review's own answers would end it.
  const [review, setReview] = useState<DueReview | "not-due">();
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let due: DueReview | undefined;
      try {
        const saved = await savedAnswers(await getStore(), studentId, "all");
        const progress = progressIn(unit, saved, topLevelOf);
        due = reviewDue(unit, progress, saved, topLevelOf, Date.now());
      } catch {
        // The phone's storage can't be read now, so nothing is known to be
        // due.
      }
      if (!cancelled) setReview(due?.skill === skill.id ? due : "not-due");
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (review === undefined) return <Loading />;
  if (review === "not-due") return otherwise;

  const { place, title } = subject;
  const subjectHref = hashOf({ kind: "subject", place });
  return (
    <>
      {/* The tag shares this row, so the skill's title keeps its whole line
          and the keypad its room. */}
      <div className="flex items-center justify-between gap-2">
        <BackLink href={subjectHref}>{title}</BackLink>
        <Tag>{text.title}</Tag>
      </div>
      <ScreenTitle>{skill.title}</ScreenTitle>
      <Round
        kind="review"
        length={REVIEW_LENGTH}
        before={REVIEW_LENGTH - review.left}
        fixedLevel
        skill={{ ...place, unit: unit.unit, skill: skill.id }}
        unit={unit}
        topLevelOf={topLevelOf}
        templates={templates}
        anotherWay={skill.anotherWay}
        // With two questions, no other skill to review is suggested between
        // them: what comes next is said at the end.
        library={[]}
        reviewLink={() => undefined}
        studentId={studentId}
        studentName={studentName}
        end={(ended) => (
          <ReviewEnd
            ended={ended}
            cleanBefore={review.clean}
            unit={unit}
            skill={skill}
            topLevelOf={topLevelOf}
            studentName={studentName}
            backTo={{ title, href: subjectHref }}
            practice={hashOf({
              kind: "practice",
              place,
              unit: unit.unit,
              skill: skill.id,
            })}
          />
        )}
      />
    </>
  );
}

function ReviewEnd({
  ended: { outcomes, mastered, saved, at },
  cleanBefore,
  unit,
  skill,
  topLevelOf,
  studentName,
  backTo,
  practice,
}: {
  ended: RoundEnd;
  /**
   * Whether the question answered before the student left, if they did, was
   * right on the first try without a hint: `ended` has only those since.
   */
  cleanBefore: boolean;
  unit: UnitBundle;
  skill: Skill;
  topLevelOf: (skill: string) => Level;
  studentName: string;
  backTo: { title: string; href: string };
  /** The address of a round of practice on the skill. */
  practice: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  // A review's answers go to the server as soon as it ends.
  useEffect(() => requestSync(), []);

  const progress = progressIn(unit, saved, topLevelOf);
  const clean = cleanBefore && cleanCount(outcomes) === outcomes.length;
  // Without the saved answers, the skill's state isn't known, and the text
  // for a skill still known is true of any review.
  const result =
    saved.length === 0
      ? "known"
      : reviewResult(progress.skills.get(skill.id), clean);
  const next =
    result === "practise"
      ? undefined
      : reviewDue(unit, progress, saved, topLevelOf, at);
  const { practise } = text.result;
  const becameMastered = ar.practice.round.summary.mastered;
  return (
    <section aria-labelledby="review-end" className="flex flex-col gap-4">
      <h2
        id="review-end"
        ref={ref}
        tabIndex={-1}
        className="text-xl font-bold outline-none"
      >
        {text.ended}
      </h2>
      {mastered ? (
        // One passed in the starting point, now mastered by practice.
        <p className="text-lg font-bold text-green-700 dark:text-green-400">
          {withName(becameMastered.before, studentName)}
          {skill.title}
          {becameMastered.after}
        </p>
      ) : (
        <p className="font-medium">
          {result === "practise"
            ? `${practise.before}${skill.title}${practise.after}`
            : withName(text.result[result], studentName)}
        </p>
      )}
      {next && <DueReviewLink unit={unit} due={next} />}
      <div className="flex flex-col gap-3">
        {result === "practise" && (
          <Button asChild size="lg" className="h-12 text-base">
            <a href={practice}>{ar.practice.round.start}</a>
          </Button>
        )}
        <BackToButton backTo={backTo} />
      </div>
    </section>
  );
}
