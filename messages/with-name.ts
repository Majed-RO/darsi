// Some feedback texts call the student by name: they hold the placeholder
// {name}, filled with the name exactly as the teacher typed it. It's never
// cut to its first word, since "عبد الله" would become "عبد".

/** Where the student's name goes in a text. */
export const NAME = "{name}";

/** The text with the student's name in place of its placeholder, if any. */
export function withName(text: string, name: string): string {
  // A function, so a "$" in the name is never read as a replacement pattern.
  return text.replaceAll(NAME, () => name);
}
