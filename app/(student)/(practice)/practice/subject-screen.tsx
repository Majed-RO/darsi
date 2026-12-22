import { hashOf } from "@/domain/practice-address";
import type { PracticeSubject } from "@/domain/practice-content";
import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";

import { BackLink, ScreenTitle, Tag } from "./screen-parts";

/** A subject: its units as headings, each with its skills in order. */
export function SubjectScreen({ subject }: { subject: PracticeSubject }) {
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
      {units.map(({ unit, title: unitTitle, published, skills }) => (
        <section
          key={unit}
          aria-labelledby={`unit-${unit}`}
          className="flex flex-col gap-3"
        >
          <h2
            id={`unit-${unit}`}
            className="flex items-center gap-2 text-lg font-bold"
          >
            {unitTitle}
            {!published && <Tag>{text.draft}</Tag>}
          </h2>
          <ol className="flex flex-col gap-2">
            {skills.map((skill) => (
              <li key={skill.id}>
                <a
                  href={hashOf({
                    kind: "lesson",
                    place,
                    unit,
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
