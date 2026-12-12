"use client";

import { useLocationHash } from "@/client/use-location-hash";
import { UNREADABLE, useCurrentStudent } from "@/client/use-current-student";
import { samePlace } from "@/domain/content";
import { type PracticeScreen, screenFromHash } from "@/domain/practice-address";
import {
  findSkill,
  type PracticeSubject,
  subjectsOf,
} from "@/domain/practice-content";
import { ar } from "@/messages/ar";
import { Loading } from "@/ui/loading";

import { SWITCH_STUDENT } from "../current-student";
import { LessonScreen } from "./lesson-screen";
import { ScreenTitle } from "./screen-parts";
import { SubjectScreen } from "./subject-screen";
import { SubjectsScreen } from "./subjects-screen";

// The practice app (ADR 018): one page, kept on the phone, whose screens are
// chosen by the address's hash (domain/practice-address.ts). It's given the
// content when the page is built, and shows only the signed-in student's
// subjects.

export function PracticeApp({
  subjects,
}: {
  /** Every subject and grade of the content, with its units. */
  subjects: readonly PracticeSubject[];
}) {
  const student = useCurrentStudent();
  const hash = useLocationHash();

  // Until the phone's storage and the address are read (the built page
  // itself, too, since it's made without either).
  if (hash === undefined || student === undefined) return <Loading />;
  // Nobody signed in: the header says so, with the way in.
  if (student === null || student === UNREADABLE) {
    return <ScreenTitle>{ar.practice.title}</ScreenTitle>;
  }

  if (student.subjects === undefined) {
    const text = ar.practice.subjects;
    return (
      <>
        <ScreenTitle>{text.title}</ScreenTitle>
        <p>
          <span className="me-2">{text.signInAgain}</span>
          <a href={SWITCH_STUDENT} className="font-medium underline">
            {text.signIn}
          </a>
        </p>
      </>
    );
  }

  // A new screen for each address, so it opens at its top (ScreenTitle).
  return (
    <Screen
      key={hash}
      screen={screenFromHash(hash)}
      subjects={subjectsOf(subjects, student.subjects)}
    />
  );
}

/**
 * The screen an address names. A subject that isn't the student's, or a
 * lesson that doesn't exist (an old address after the content changed),
 * opens the nearest screen that does.
 */
function Screen({
  screen,
  subjects,
}: {
  screen: PracticeScreen;
  subjects: readonly PracticeSubject[];
}) {
  if (screen.kind !== "subjects") {
    const subject = subjects.find((s) => samePlace(s.place, screen.place));
    if (subject) {
      const found =
        screen.kind === "lesson"
          ? findSkill(subject, screen.unit, screen.skill)
          : undefined;
      return found ? (
        <LessonScreen subject={subject} skill={found.skill} />
      ) : (
        <SubjectScreen subject={subject} />
      );
    }
  }
  return <SubjectsScreen subjects={subjects} />;
}
