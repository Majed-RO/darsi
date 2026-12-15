// What the practice app shows of the content (ADR 018): every subject and
// grade of the catalog with its built units, of which a student sees only
// their own class's subjects.

import {
  type Catalog,
  type ContentPlace,
  samePlace,
  type UnitBundle,
} from "./content";
import type {
  MisconceptionEntry,
  MisconceptionLibrary,
} from "./misconception-library";

/** A subject and grade with its units, in teaching order. */
export type PracticeSubject = {
  place: ContentPlace;
  title: string;
  units: UnitBundle[];
  /**
   * The subject's misconception library, as much of it as practice needs:
   * which skills each entry suggests reviewing.
   */
  misconceptions: Pick<MisconceptionEntry, "id" | "review">[];
};

/**
 * Joins the catalog with the built units and the subjects' misconception
 * libraries. Throws if the catalog names a unit that wasn't built, which only
 * a broken build can cause.
 */
export function practiceSubjects(
  catalog: Catalog,
  bundles: readonly UnitBundle[],
  libraries: readonly MisconceptionLibrary[],
): PracticeSubject[] {
  return catalog.subjects.map(({ units, title, ...place }) => ({
    place,
    title,
    units: units.map(({ unit }) => {
      const bundle = bundles.find(
        (b) => b.unit === unit && samePlace(b, place),
      );
      if (!bundle) throw new Error(`The unit "${unit}" wasn't built`);
      return bundle;
    }),
    misconceptions: (
      libraries.find(
        (l) => l.curriculum === place.curriculum && l.subject === place.subject,
      )?.entries ?? []
    ).map(({ id, review }) => ({ id, review })),
  }));
}

/**
 * A student's subjects, in their class's order. A subject whose content this
 * build doesn't have is left out.
 */
export function subjectsOf(
  all: readonly PracticeSubject[],
  places: readonly ContentPlace[],
): PracticeSubject[] {
  const mine: PracticeSubject[] = [];
  for (const place of places) {
    const subject = all.find((s) => samePlace(s.place, place));
    if (subject && !mine.includes(subject)) mine.push(subject);
  }
  return mine;
}

/** A skill of a subject, with its unit, or undefined if there's none. */
export function findSkill(
  subject: PracticeSubject,
  unitId: string,
  skillId: string,
): { unit: UnitBundle; skill: UnitBundle["skills"][number] } | undefined {
  const unit = subject.units.find((u) => u.unit === unitId);
  const skill = unit?.skills.find((s) => s.id === skillId);
  return unit && skill ? { unit, skill } : undefined;
}
