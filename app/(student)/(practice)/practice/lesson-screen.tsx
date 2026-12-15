import type { UnitBundle } from "@/domain/content";
import { hashOf } from "@/domain/practice-address";
import type { PracticeSubject } from "@/domain/practice-content";
import { ar } from "@/messages/ar";
import { Button } from "@/ui/button";
import { LessonBlocks, LessonLine } from "@/ui/lesson-content";

import { BackLink, ScreenTitle } from "./screen-parts";

/**
 * A skill's lesson: what the student will be able to do, the explanation,
 * one quick question whose answer opens on request, and the way to practise.
 * Opened as a review another skill suggested, it leads back to that skill.
 */
export function LessonScreen({
  subject,
  skill,
  practice,
  backTo,
}: {
  subject: PracticeSubject;
  skill: UnitBundle["skills"][number];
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
