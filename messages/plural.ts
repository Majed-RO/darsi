// Arabic changes the counted word with the number: إجابة واحدة (1),
// إجابتان (2), ٣ إجابات (3 to 10), ١١ إجابةً (11 to 99), ١٠٠ إجابة (100).
// A text that counts something has one version per form, and this picks the
// form for a number. These are the Unicode CLDR rules for Arabic, written out
// instead of using Intl.PluralRules, like the digits (ADR 011).

export type PluralForm = "zero" | "one" | "two" | "few" | "many" | "other";

/** The plural form Arabic uses for a whole number of things (n ≥ 0). */
export function arabicPluralForm(n: number): PluralForm {
  if (n === 0) return "zero";
  if (n === 1) return "one";
  if (n === 2) return "two";
  const lastTwoDigits = n % 100;
  if (lastTwoDigits >= 3 && lastTwoDigits <= 10) return "few";
  if (lastTwoDigits >= 11) return "many";
  return "other";
}
