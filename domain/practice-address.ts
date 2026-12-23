// The practice app's screens and their addresses (ADR 018). The practice app
// is one page that the phone keeps for offline use, so its screens are told
// apart by the part of the address after "#", which never reaches the
// server. The addresses follow the content's folders:
//
//   /practice                                                  the student's subjects
//   /practice#guide                                            how learning in Darsi works
//   /practice#install, #about, #contact                        the side menu's other pages
//   /practice#palestine/math/grade-7                           a subject: its units and skills
//   /practice#palestine/math/grade-7/<unit>                    a unit's starting point: its diagnostic
//   /practice#palestine/math/grade-7/<unit>/<skill>            a skill's lesson
//   /practice#palestine/math/grade-7/<unit>/<skill>/practice   a round of practice on the skill
//   /practice#palestine/math/grade-7/<unit>/<skill>/review     the skill's review, a week after it was mastered
//
// A skill suggested for review, from another skill of its unit, has its own
// addresses, so its lesson leads back to that skill and its round is
// recorded as a suggested review:
//
//   …/<unit>/<skill>/review-for/<from>            the lesson, reviewed for <from>
//   …/<unit>/<skill>/review-for/<from>/practice   a round of it, as a review
//
// Anything else, such as an old or mistyped address, opens the first screen.

import { type ContentPlace, gradeFromFolder, idSchema } from "./content";

/** A skill's screen: its unit and ID, and the skill it's reviewed for. */
type OnSkill = {
  place: ContentPlace;
  unit: string;
  skill: string;
  /** The skill of the same unit that suggested reviewing this one. */
  reviewFor?: string;
};

/**
 * The pages about Darsi itself, the same for everyone, signed in or not. Each
 * one's kind is its whole address: no subject's has fewer than three parts.
 */
const PAGES = ["guide", "install", "about", "contact"] as const;
export type InfoPage = (typeof PAGES)[number];

export type PracticeScreen =
  | { kind: "subjects" }
  | { kind: InfoPage }
  | { kind: "subject"; place: ContentPlace }
  | { kind: "starting-point"; place: ContentPlace; unit: string }
  | ({ kind: "lesson" } & OnSkill)
  | ({ kind: "practice" } & OnSkill)
  | ({ kind: "review" } & Omit<OnSkill, "reviewFor">);

const SUBJECTS: PracticeScreen = { kind: "subjects" };

/** The last part of a practice round's address. */
const PRACTICE = "practice";

/** The last part of a review's address. */
const REVIEW = "review";

/** The part of a suggested review's address naming the skill it's for. */
const REVIEW_FOR = "review-for";

/** The screen an address's hash ("#…", or "" for none) names. */
export function screenFromHash(hash: string): PracticeScreen {
  const page = PAGES.find((name) => hash === `#${name}`);
  if (page) return { kind: page };

  const [curriculum, subject, gradeFolder, unit, skill, ...rest] = hash
    .replace(/^#/, "")
    .split("/");
  const grade =
    gradeFolder === undefined ? undefined : gradeFromFolder(gradeFolder);
  if (grade === undefined || !isId(curriculum) || !isId(subject))
    return SUBJECTS;

  const place = { curriculum: curriculum!, subject: subject!, grade };
  if (unit === undefined) return { kind: "subject", place };
  if (!isId(unit)) return SUBJECTS;
  if (skill === undefined) return { kind: "starting-point", place, unit };
  if (!isId(skill)) return SUBJECTS;
  if (rest.length === 1 && rest[0] === REVIEW) {
    return { kind: "review", place, unit, skill };
  }

  const end = skillAddressEnd(rest);
  if (end === undefined) return SUBJECTS;
  return {
    kind: end.practice ? "practice" : "lesson",
    place,
    unit,
    skill,
    ...(end.reviewFor !== undefined && { reviewFor: end.reviewFor }),
  };
}

/** Whether a screen is one of the pages about Darsi itself. */
export function isInfoPage(
  screen: PracticeScreen,
): screen is { kind: InfoPage } {
  return PAGES.some((name) => name === screen.kind);
}

/** What follows a skill in its address, or undefined if it's not known. */
function skillAddressEnd(
  rest: readonly string[],
): { practice: boolean; reviewFor?: string } | undefined {
  const [first, second, third, ...more] = rest;
  if (first === undefined) return { practice: false };
  if (first === PRACTICE && second === undefined) return { practice: true };
  if (first !== REVIEW_FOR || !isId(second) || more.length > 0)
    return undefined;
  if (third === undefined) return { practice: false, reviewFor: second };
  if (third === PRACTICE) return { practice: true, reviewFor: second };
  return undefined;
}

/** The hash that opens a screen: "#" for the first one. */
export function hashOf(screen: PracticeScreen): string {
  switch (screen.kind) {
    case "subjects":
      return "#";
    case "guide":
    case "install":
    case "about":
    case "contact":
      return `#${screen.kind}`;
    case "subject":
      return `#${placePath(screen.place)}`;
    case "starting-point":
      return `#${placePath(screen.place)}/${screen.unit}`;
    case "lesson":
      return skillPath(screen);
    case "practice":
      return `${skillPath(screen)}/${PRACTICE}`;
    case "review":
      return `${skillPath(screen)}/${REVIEW}`;
  }
}

function skillPath({ place, unit, skill, reviewFor }: OnSkill): string {
  const review = reviewFor === undefined ? "" : `/${REVIEW_FOR}/${reviewFor}`;
  return `#${placePath(place)}/${unit}/${skill}${review}`;
}

function placePath({ curriculum, subject, grade }: ContentPlace): string {
  return `${curriculum}/${subject}/grade-${grade}`;
}

function isId(part: string | undefined): boolean {
  return idSchema.safeParse(part).success;
}
