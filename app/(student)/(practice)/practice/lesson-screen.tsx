import { useSavedAnswers } from "@/client/use-saved-answers";
import type { UnitBundle } from "@/domain/content";
import type { Level } from "@/domain/item";
import { pathIn, startWith } from "@/domain/learning-path";
import { hashOf } from "@/domain/practice-address";
import type { PracticeSubject } from "@/domain/practice-content";
import { ar } from "@/messages/ar";
import { Button } from "@/ui/button";
import { LessonBlocks, LessonLine } from "@/ui/lesson-content";

import { BackLink, ScreenTitle } from "./screen-parts";

/**
 * A skill's lesson: what the student will be able to do, the explanation,
 * one quick question whose answer opens on request, and the way to practise.
 * If it builds on a skill the student doesn't know, it suggests that one
 * first. Opened as a review another skill suggested, it leads back to that
 * skill, and suggests nothing else.
 */
export function LessonScreen({
  subject,
  unit,
  skill,
  topLevelOf,
  studentId,
  practice,
  backTo,
}: {
  subject: PracticeSubject;
  unit: UnitBundle;
  skill: UnitBundle["skills"][number];
  /** The top level of a skill of the unit, from its item templates. */
  topLevelOf: (skill: string) => Level;
  studentId: string;
  /** The address of a round of practice, if the skill has questions. */
  practice?: string;
  /** The skill that suggested reviewing this one, and its practice. */
  backTo?: { title: string; href: string };
}) {
  const { lesson } = skill;
  const text = ar.practice.lesson;
  return (
    <>
      {backTo ? (
        <BackLink href={backTo.href}>{backTo.title}</BackLink>
      ) : (
        <BackLink href={hashOf({ kind: "subject", place: subject.place })}>
          {subject.title}
        </BackLink>
      )}
      <ScreenTitle>{skill.title}</ScreenTitle>
      {!backTo && (
        <StartWith
          subject={subject}
          unit={unit}
          skill={skill.id}
          topLevelOf={topLevelOf}
          studentId={studentId}
        />
      )}
      <p className="rounded-lg bg-muted p-3">
        <strong className="me-1">{text.objective}</strong>
        <LessonLine line={lesson.objective} />
      </p>
      <div className="flex flex-col gap-4 leading-loose">
        <LessonBlocks blocks={lesson.body} />
      </div>
      <section
        aria-labelledby="quick-check"
        className="flex flex-col gap-2 rounded-xl border p-4"
      >
        <h2 id="quick-check" className="text-lg font-bold">
          {text.check}
        </h2>
        <p>
          <LessonLine line={lesson.check.question} />
        </p>
        <details>
          <summary className="cursor-pointer font-medium">
            {text.showAnswer}
          </summary>
          <p className="mt-2">
            <LessonLine line={lesson.check.answer} />
          </p>
        </details>
      </section>
      {practice && (
        <Button asChild size="lg" className="h-12 text-base">
          <a href={practice}>{ar.practice.round.start}</a>
        </Button>
      )}
    </>
  );
}

/**
 * The skill to start with instead, when this one builds on one the student
 * doesn't know: advice only, since the lesson and its practice stay open.
 */
function StartWith({
  subject,
  unit,
  skill,
  topLevelOf,
  studentId,
}: {
  subject: PracticeSubject;
  unit: UnitBundle;
  skill: string;
  topLevelOf: (skill: string) => Level;
  studentId: string;
}) {
  // The lesson doesn't wait for them: it shows at once, without the advice.
  const attempts = useSavedAnswers(studentId, "all");
  if (attempts === undefined) return null;
  const { progress, suggestion } = pathIn(unit, attempts, topLevelOf);
  const id = startWith(unit, progress, skill, suggestion);
  const earlier = unit.skills.find((s) => s.id === id);
  if (!earlier) return null;

  const { before, after, go } = ar.practice.startWith;
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border p-4">
      <p>
        {before}
        {earlier.title}
        {after}
      </p>
      <Button asChild variant="outline">
        <a
          href={hashOf({
            kind: "lesson",
            place: subject.place,
            unit: unit.unit,
            skill: earlier.id,
          })}
        >
          {go}
        </a>
      </Button>
    </div>
  );
}
