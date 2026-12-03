// Digits on screen and in typed input (ADR 011).
//
// Darsi shows numbers in Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩). Phones type digits
// in three scripts: Arabic-Indic, Persian (۰۱۲۳۴۵۶۷۸۹, whose 4, 5 and 6 look
// different) and Western (0123456789). Each script's digits are ten
// consecutive code points, so a digit's value is its distance from that
// script's zero. Every digit is one UTF-16 unit, so conversion never changes a
// string's length.

const WESTERN_ZERO = 0x30;
const ARABIC_INDIC_ZERO = 0x0660;
const PERSIAN_ZERO = 0x06f0;

const ZEROS = [WESTERN_ZERO, ARABIC_INDIC_ZERO, PERSIAN_ZERO];

/** The value (0–9) of a digit in any of the three scripts, or `undefined`. */
export function digitValue(char: string): number | undefined {
  if (char.length !== 1) return undefined;
  const code = char.charCodeAt(0);
  const zero = ZEROS.find((z) => code >= z && code <= z + 9);
  return zero === undefined ? undefined : code - zero;
}

function convertDigits(text: string, zero: number): string {
  let result = "";
  for (const char of text) {
    const value = digitValue(char);
    result += value === undefined ? char : String.fromCharCode(zero + value);
  }
  return result;
}

/**
 * Replaces Arabic-Indic and Persian digits with Western ones, before typed
 * input (a PIN, a class code, an answer) is checked. Every other character is
 * kept as it is.
 */
export function toWesternDigits(text: string): string {
  return convertDigits(text, WESTERN_ZERO);
}

/**
 * Replaces Western and Persian digits with Arabic-Indic ones, for display.
 * Every other character is kept as it is.
 */
export function toArabicIndicDigits(text: string): string {
  return convertDigits(text, ARABIC_INDIC_ZERO);
}

/**
 * A whole number as it appears on screen: Arabic-Indic digits, with a hyphen
 * minus first, in reading order, for a negative number. Read right to left,
 * first means on the right: -5 is drawn "٥-", as in the school books. Where
 * the sign ends up depends on the direction around it, so the UI prints
 * numbers only through its number component, which fixes their direction.
 *
 * @throws {RangeError} if `value` isn't a safe integer: Darsi's numbers are
 * whole numbers, and anything else is a bug upstream.
 */
export function formatInteger(value: number): string {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Not a whole number: ${value}`);
  }
  // String() never uses exponent notation for safe integers, and String(-0)
  // is "0", so zero never shows a minus sign.
  return toArabicIndicDigits(String(value));
}
