import type { Attempt } from "@/domain/attempt";
import { type DiagnosticStage, diagnosticStage } from "@/domain/diagnostic";
import { hashOf } from "@/domain/practice-address";
import type { PracticeSubject } from "@/domain/practice-content";
import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";

import { BackLink, ScreenTitle, Tag } from "./screen-parts";

/**
 * A subject: its units as headings, each with its starting point, until the
 * student finishes it, and its skills in order.
 */
export function SubjectScreen({
  subject,
  diagnosticAnswers,
}: {
  subject: PracticeSubject;
  diagnosticAnswers: readonly Attempt[];
}) {
  const { place, title, units } = subject;
  const text = ar.practice.subject;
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
      {units.length === 0 && (
        <p className="text-muted-foreground">{text.noLessons}</p>
      )}
      {units.map((unit) => (
        <section
          key={unit.unit}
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
          <StartingPointCard
            stage={diagnosticStage(unit, diagnosticAnswers)}
            href={hashOf({ kind: "starting-point", place, unit: unit.unit })}
          />
          <ol className="flex flex-col gap-2">
            {unit.skills.map((skill) => (
              <li key={skill.id}>
                <a
                  href={hashOf({
                    kind: "lesson",
                    place,
                    unit: unit.unit,
                    skill: skill.id,
                  })}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-muted"
                >
                  {skill.title}
                  {skill.kind === "prerequisite" && <Tag>{text.review}</Tag>}
                </a>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}

/** The way to a unit's starting point, or back to it, until it's finished. */
function StartingPointCard({
  stage,
  href,
}: {
  stage: DiagnosticStage;
  href: string;
}) {
  if (stage === "none" || stage === "finished") return null;
  const { title, card } = ar.practice.startingPoint;
  return (
    <a
      href={href}
      className="flex flex-col gap-1 rounded-xl border-2 border-primary p-4 hover:bg-muted"
    >
      <span className="font-bold">
        {stage === "begun" ? card.begun : title}
      </span>
      <span className="text-sm text-muted-foreground">{card.about}</span>
    </a>
  );
}
