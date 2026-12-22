import { Lightbulb } from "lucide-react";

import type { Attempt } from "@/domain/attempt";
import { unitToWelcome } from "@/domain/diagnostic";
import { hashOf } from "@/domain/practice-address";
import type { PracticeSubject } from "@/domain/practice-content";
import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";

import { ScreenTitle } from "./screen-parts";

/**
 * The first screen, always: one card per subject of the student's class,
 * then the guide's.
 */
export function SubjectsScreen({
  subjects,
  diagnosticAnswers,
}: {
  subjects: readonly PracticeSubject[];
  diagnosticAnswers: readonly Attempt[];
}) {
  const text = ar.practice.subjects;
  return (
    <>
      <ScreenTitle>{text.title}</ScreenTitle>
      {subjects.length === 0 ? (
        <p className="text-muted-foreground">{text.none}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {subjects.map(({ place, title, units }) => {
            const subject = hashOf({ kind: "subject", place });
            // Until a first answer, the subject opens on the welcome to its
            // starting point. Only from here: a student who chose the lessons
            // doesn't meet it again on the way back from each one.
            const welcome = unitToWelcome(units, diagnosticAnswers);
            const href = welcome
              ? hashOf({ kind: "starting-point", place, unit: welcome.unit })
              : subject;
            return (
              <li key={subject}>
                <a
                  href={href}
                  className="flex flex-col gap-1 rounded-xl border p-4 hover:bg-muted"
                >
                  <span className="text-lg font-bold">{title}</span>
                  <span className="text-sm text-muted-foreground">
                    {gradeName(place.grade)}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      <a
        href={hashOf({ kind: "guide" })}
        className="flex items-center gap-3 rounded-xl bg-muted p-4 font-medium underline-offset-4 hover:underline"
      >
        <Lightbulb aria-hidden="true" className="size-5 shrink-0" />
        {ar.practice.guide.title}
      </a>
    </>
  );
}
