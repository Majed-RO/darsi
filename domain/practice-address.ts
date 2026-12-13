// The practice app's screens and their addresses (ADR 018). The practice app
// is one page that the phone keeps for offline use, so its screens are told
// apart by the part of the address after "#", which never reaches the
// server. The addresses follow the content's folders:
//
//   /practice                                                  the student's subjects
//   /practice#palestine/math/grade-7                           a subject: its units and skills
//   /practice#palestine/math/grade-7/<unit>/<skill>            a skill's lesson
//   /practice#palestine/math/grade-7/<unit>/<skill>/practice   a round of practice on the skill
//
// Anything else, such as an old or mistyped address, opens the first screen.

import { type ContentPlace, gradeFromFolder, idSchema } from "./content";

export type PracticeScreen =
  | { kind: "subjects" }
  | { kind: "subject"; place: ContentPlace }
  | { kind: "lesson"; place: ContentPlace; unit: string; skill: string }
  | { kind: "practice"; place: ContentPlace; unit: string; skill: string };

const SUBJECTS: PracticeScreen = { kind: "subjects" };

/** The last part of a practice round's address. */
const PRACTICE = "practice";

/** The screen an address's hash ("#…", or "" for none) names. */
export function screenFromHash(hash: string): PracticeScreen {
  const parts = hash.replace(/^#/, "").split("/");
  const practice = parts.length === 6 && parts[5] === PRACTICE;
  if (practice) parts.pop();
  if (parts.length !== 3 && parts.length !== 5) return SUBJECTS;

  const [curriculum, subject, gradeFolder, unit, skill] = parts;
  const grade = gradeFromFolder(gradeFolder!);
  const ids = [curriculum, subject, unit, skill].filter((p) => p !== undefined);
  if (grade === undefined || !ids.every(isId)) return SUBJECTS;

  const place = { curriculum: curriculum!, subject: subject!, grade };
  if (unit === undefined || skill === undefined) {
    return { kind: "subject", place };
  }
  return { kind: practice ? "practice" : "lesson", place, unit, skill };
}

/** The hash that opens a screen: "#" for the first one. */
export function hashOf(screen: PracticeScreen): string {
  switch (screen.kind) {
    case "subjects":
      return "#";
    case "subject":
      return `#${placePath(screen.place)}`;
    case "lesson":
      return `#${placePath(screen.place)}/${screen.unit}/${screen.skill}`;
    case "practice":
      return `#${placePath(screen.place)}/${screen.unit}/${screen.skill}/${PRACTICE}`;
  }
}

function placePath({ curriculum, subject, grade }: ContentPlace): string {
  return `${curriculum}/${subject}/grade-${grade}`;
}

function isId(part: string): boolean {
  return idSchema.safeParse(part).success;
}
