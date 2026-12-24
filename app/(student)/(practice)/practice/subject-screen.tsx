import { useNow } from "@/client/use-now";
import { useSavedAnswers } from "@/client/use-saved-answers";
import type { Attempt } from "@/domain/attempt";
import type { UnitBundle } from "@/domain/content";
import type { Level } from "@/domain/item";
import { pathIn } from "@/domain/learning-path";
import { reviewDue } from "@/domain/mastery";
import { hashOf } from "@/domain/practice-address";
import type { PracticeSubject } from "@/domain/practice-content";
import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";
import { Loading } from "@/ui/loading";
import { NumberText } from "@/ui/number-text";

import { DueReviewLink } from "./due-review";
import { NextStep } from "./next-step";
import { BackLink, ScreenTitle, Tag } from "./screen-parts";
import { IconsExplained, SkillList } from "./skill-list";

const text = ar.practice.subject;

/**
 * A subject: its units, each with what to do next in it, the review that's
 * due if there is one, and its skills in order, with where the student is in
 * each one.
 */
export function SubjectScreen({
  subject,
  studentId,
  topLevelOf,
}: {
  subject: PracticeSubject;
  studentId: string;
  /** A skill's top level, from its item templates. */
  topLevelOf: (unit: string, skill: string) => Level;
}) {
  const { place, title, units } = subject;
  const attempts = useSavedAnswers(studentId, "all");
  return (
    <>
      <BackLink href={hashOf({ kind: "subjects" })}>
        {ar.practice.subjects.title}
      </BackLink>
      <ScreenTitle>
        {title}
        {ar.common.separator}
        {gradeName(place.grade)}
      </ScreenTitle>
      <a
        href={hashOf({ kind: "guide" })}
        className="w-fit text-sm underline underline-offset-4"
      >
        {ar.practice.guide.title}
      </a>
      {units.length === 0 ? (
        <p className="text-muted-foreground">{text.noLessons}</p>
      ) : attempts === undefined ? (
        <Loading />
      ) : (
        units.map((unit) => (
          <Unit
            key={unit.unit}
            unit={unit}
            attempts={attempts}
            topLevelOf={(skill) => topLevelOf(unit.unit, skill)}
          />
        ))
      )}
    </>
  );
}

function Unit({
  unit,
  attempts,
  topLevelOf,
}: {
  unit: UnitBundle;
  attempts: readonly Attempt[];
  topLevelOf: (skill: string) => Level;
}) {
  const now = useNow();
  const { progress, suggestion } = pathIn(unit, attempts, topLevelOf);
  const due = reviewDue(unit, progress, attempts, topLevelOf, now);
  const mastered = [...progress.skills.values()].filter(
    ({ state }) => state === "mastered",
  ).length;
  return (
    <section
      aria-labelledby={`unit-${unit.unit}`}
      className="flex flex-col gap-3"
    >
      <h2
        id={`unit-${unit.unit}`}
        className="flex items-center gap-2 text-lg font-bold"
      >
        {unit.title}
        {!unit.published && <Tag>{text.draft}</Tag>}
      </h2>
      {mastered > 0 && (
        <p className="flex gap-1 text-sm">
          {text.mastered}
          <NumberText value={mastered} />
        </p>
      )}
      <NextStep unit={unit} suggestion={suggestion} />
      {due && <DueReviewLink unit={unit} due={due} />}
      <IconsExplained />
      <SkillList unit={unit} skills={progress.skills} />
    </section>
  );
}
