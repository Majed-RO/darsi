// Students' names. A student is known by first name, unique within a class.
// Arabic writes one name in several ways (أحمد and احمد, هدى and هدي, فائز and
// فايز), so two names are compared through a key that drops those
// differences. A false clash costs the teacher one added letter ("أحمد م"); a
// missed one would put two look-alike names on the teacher's page.

import { toWesternDigits } from "./digits";

/** The longest name, so that it fits on a phone's screen. */
export const STUDENT_NAME_MAX_LENGTH = 30;

/** Invisible characters, such as the marks that fix text direction. */
const INVISIBLE = /\p{Cf}/gu;
const SPACES = /\s+/gu;

/** Vowel marks (harakat, tanween, shadda, sukun) and other combining marks. */
const MARKS = /\p{Mn}/gu;
/** The tatweel, which only stretches a word: محـمـد. */
const TATWEEL = /ـ/gu;
const PUNCTUATION = /\p{P}/gu;

/** Letters written in several ways, and the one they're compared as. */
const SAME_LETTER: Record<string, string> = {
  // Alef with hamza above or below, with madda, and alef wasla.
  أ: "ا",
  إ: "ا",
  آ: "ا",
  ٱ: "ا",
  // Alef maqsura, and yeh with hamza: هدى and هدي, فائز and فايز.
  ى: "ي",
  ئ: "ي",
  // Waw with hamza: رؤى and روى.
  ؤ: "و",
  // Teh marbuta: فاطمة and فاطمه.
  ة: "ه",
  // The Persian yeh and keheh that some keyboards type.
  ی: "ي",
  ک: "ك",
};
const LETTERS = new RegExp(`[${Object.keys(SAME_LETTER).join("")}]`, "gu");

/**
 * A typed name as it's stored and shown: invisible characters removed, spaces
 * trimmed and runs of spaces made one. Everything else is kept as typed.
 */
export function cleanStudentName(typed: string): string {
  return typed
    .replace(INVISIBLE, "")
    .normalize("NFKC")
    .replace(SPACES, " ")
    .trim();
}

export type ParsedStudentName =
  | { ok: true; name: string; key: string }
  | {
      ok: false;
      /** `empty` also covers a name that is only spaces or marks. */
      error: "empty" | "too-long";
    };

/**
 * A typed name, cleaned, with its key, or why it isn't a name: it's empty
 * (only spaces or marks count as empty), or longer than
 * `STUDENT_NAME_MAX_LENGTH` once cleaned.
 */
export function parseStudentName(typed: string): ParsedStudentName {
  const name = cleanStudentName(typed);
  const key = studentNameKey(name);
  if (key === "") return { ok: false, error: "empty" };
  if (name.length > STUDENT_NAME_MAX_LENGTH) {
    return { ok: false, error: "too-long" };
  }
  return { ok: true, name, key };
}

/**
 * The form two names are compared in: names with the same key are the same
 * name. It ignores spaces, punctuation, vowel marks, the tatweel, the letter
 * forms above, the digits' script and Latin letter case. A name whose key is
 * empty (only spaces or marks, for example) isn't a name.
 */
export function studentNameKey(name: string): string {
  return (
    toWesternDigits(
      name
        // Removed first, as in cleanStudentName, so that a name and its cleaned
        // form are normalized alike.
        .replace(INVISIBLE, "")
        // Arabic presentation forms (from a pasted PDF, for example) become
        // plain letters, and a letter typed with a separate hamza or madda
        // becomes one character.
        .normalize("NFKC")
        .toLowerCase()
        .replace(MARKS, "")
        .replace(TATWEEL, "")
        .replace(SPACES, "")
        .replace(PUNCTUATION, "")
        .replace(LETTERS, (letter) => SAME_LETTER[letter] ?? letter),
    )
      // Removing a space or a mark can leave two characters side by side that
      // Unicode joins into one (the parts of a Korean syllable, for example), so
      // the key is normalized again; otherwise "ᄀ ᅡ" and "가" would differ.
      .normalize("NFKC")
  );
}
