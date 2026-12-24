"use client";

import { skillTemplates } from "@content/templates";

import { useUnlocked } from "@/client/app-lock";
import { useLocationHash } from "@/client/use-location-hash";
import { UNREADABLE, useCurrentStudent } from "@/client/use-current-student";
import { useSavedAnswers } from "@/client/use-saved-answers";
import { useNewestVersion } from "@/client/use-update";
import type { Attempt } from "@/domain/attempt";
import { samePlace } from "@/domain/content";
import { type ItemTemplate, type Level, topLevel } from "@/domain/item";
import {
  hashOf,
  type InfoPage,
  isInfoPage,
  type PracticeScreen,
  screenFromHash,
} from "@/domain/practice-address";
import {
  findSkill,
  type PracticeSubject,
  subjectsOf,
} from "@/domain/practice-content";
import { ar } from "@/messages/ar";
import { Loading } from "@/ui/loading";

import { SWITCH_STUDENT } from "../current-student";
import { AppLock } from "./app-lock";
import { InfoScreen } from "./info-screens";
import { LessonScreen } from "./lesson-screen";
import { PracticeRoundScreen } from "./practice-round-screen";
import { ReviewScreen } from "./review-screen";
import { ScreenTitle } from "./screen-parts";
import { StartingPointScreen } from "./starting-point-screen";
import { SubjectScreen } from "./subject-screen";
import { SubjectsScreen } from "./subjects-screen";

// The practice app (ADR 018): one page, kept on the phone, whose screens are
// chosen by the address's hash (domain/practice-address.ts). It's given the
// content when the page is built, and shows only the signed-in student's
// subjects. The skills' item templates are code, not data, so they're
// imported here, in the browser's code, rather than passed by the page.

export function PracticeApp({
  subjects,
  contactEmail,
  version,
}: {
  /** Every subject and grade of the content, with its units. */
  subjects: readonly PracticeSubject[];
  /** The address of the contact page; without one, there's no such page. */
  contactEmail: string | undefined;
  /** This build's name, for the page about Darsi (app-version.ts). */
  version: string;
}) {
  const isNewest = useNewestVersion();
  const student = useCurrentStudent();
  const hash = useLocationHash();
  const known = student && student !== UNREADABLE ? student : undefined;
  const diagnosticAnswers = useSavedAnswers(known?.id, "diagnostic");
  // Here, not in the lock: reading the guide is using Darsi too.
  const unlocked = useUnlocked(known);

  // Until the phone's storage and the address are read (the built page
  // itself, too, since it's made without either), and a new version already
  // on the phone is used, before anything of the old one shows.
  if (!isNewest || hash === undefined || student === undefined) {
    return <Loading />;
  }

  const asked = screenFromHash(hash);
  const screen =
    asked.kind === "contact" && contactEmail === undefined
      ? ({ kind: "subjects" } as const)
      : asked;
  // The same for everyone, so they open before anyone signs in.
  if (isInfoPage(screen)) {
    return (
      <InfoScreen
        key={screen.kind}
        page={screen.kind}
        signedIn={student !== null && student !== UNREADABLE}
        contactEmail={contactEmail}
        version={version}
      />
    );
  }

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

  // A new screen for each address, so it opens at its top (ScreenTitle), and
  // for each student, so a round started for one student (before a switch in
  // another tab) never saves answers for the next. Each one is behind the
  // student's PIN.
  return (
    <AppLock key={`${student.id}${hash}`} student={student} unlocked={unlocked}>
      {diagnosticAnswers === undefined ? (
        // They say whether a subject opens on a welcome.
        <Loading />
      ) : (
        <Screen
          screen={screen}
          subjects={subjectsOf(subjects, student.subjects)}
          studentId={student.id}
          studentName={student.displayName}
          diagnosticAnswers={diagnosticAnswers}
        />
      )}
    </AppLock>
  );
}

/** A skill's item templates, or undefined if the build has none for it. */
function templatesOf(
  subject: PracticeSubject,
  unit: string,
  skill: string,
): readonly ItemTemplate[] | undefined {
  return skillTemplates.find(
    (s) => samePlace(s, subject.place) && s.unit === unit && s.skill === skill,
  )?.templates;
}

/** A skill's top level, which mastering it is judged at. */
function topLevelOf(
  subject: PracticeSubject,
  unit: string,
  skill: string,
): Level {
  return topLevel(templatesOf(subject, unit, skill) ?? []);
}

/**
 * The screen an address names. A subject that isn't the student's, or a
 * lesson that doesn't exist (an old address after the content changed),
 * opens the nearest screen that does.
 */
function Screen({
  screen,
  subjects,
  studentId,
  studentName,
  diagnosticAnswers,
}: {
  screen: Exclude<PracticeScreen, { kind: InfoPage }>;
  subjects: readonly PracticeSubject[];
  studentId: string;
  studentName: string;
  diagnosticAnswers: readonly Attempt[];
}) {
  const subject =
    screen.kind === "subjects"
      ? undefined
      : subjects.find((s) => samePlace(s.place, screen.place));
  if (screen.kind === "subjects" || !subject) {
    return (
      <SubjectsScreen
        subjects={subjects}
        diagnosticAnswers={diagnosticAnswers}
      />
    );
  }

  const subjectScreen = (
    <SubjectScreen
      subject={subject}
      studentId={studentId}
      topLevelOf={(unit, skill) => topLevelOf(subject, unit, skill)}
    />
  );
  if (screen.kind === "subject") return subjectScreen;

  if (screen.kind === "starting-point") {
    const unit = subject.units.find((u) => u.unit === screen.unit);
    if (!unit || unit.diagnostic.length === 0) return subjectScreen;
    return (
      <StartingPointScreen
        subject={subject}
        unit={unit}
        templatesOf={(skill) => templatesOf(subject, unit.unit, skill)}
        studentId={studentId}
        studentName={studentName}
        attempts={diagnosticAnswers}
      />
    );
  }

  const found = findSkill(subject, screen.unit, screen.skill);
  if (!found) return subjectScreen;
  const templates = templatesOf(subject, screen.unit, screen.skill);
  if (screen.kind === "review") {
    if (!templates) return subjectScreen;
    return (
      <ReviewScreen
        subject={subject}
        unit={found.unit}
        skill={found.skill}
        templates={templates}
        topLevelOf={(skill) => topLevelOf(subject, screen.unit, skill)}
        studentId={studentId}
        studentName={studentName}
        otherwise={subjectScreen}
      />
    );
  }

  // A review for a skill the unit doesn't have opens as the skill itself.
  const reviewFor = found.unit.skills.find(
    (s) => s.id === screen.reviewFor && s.id !== screen.skill,
  );
  const onSkill = {
    place: screen.place,
    unit: screen.unit,
    skill: screen.skill,
    ...(reviewFor && { reviewFor: reviewFor.id }),
  };
  if (screen.kind === "practice" && templates) {
    return (
      <PracticeRoundScreen
        subject={subject}
        unit={found.unit}
        skill={found.skill}
        templates={templates}
        topLevelOf={(skill) => topLevelOf(subject, screen.unit, skill)}
        studentId={studentId}
        studentName={studentName}
        reviewFor={reviewFor}
      />
    );
  }
  return (
    <LessonScreen
      subject={subject}
      unit={found.unit}
      skill={found.skill}
      topLevelOf={(skill) => topLevelOf(subject, screen.unit, skill)}
      studentId={studentId}
      practice={templates && hashOf({ kind: "practice", ...onSkill })}
      backTo={
        reviewFor && {
          title: reviewFor.title,
          href: hashOf({
            kind: "practice",
            place: screen.place,
            unit: screen.unit,
            skill: reviewFor.id,
          }),
        }
      }
    />
  );
}
