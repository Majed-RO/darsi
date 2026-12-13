// Messages that take turns: one of a few texts for the same situation, chosen
// by a count (such as the question's number), so the next question shows the
// next text and never the one just shown. Chosen by a count, not by chance,
// so what a student sees can be tested.

/** The `n`th text of a list, from 1, starting over after the last. */
export function inTurn<T>(texts: readonly T[], n: number): T {
  if (texts.length === 0) throw new RangeError("No texts to choose from");
  const index = (((n - 1) % texts.length) + texts.length) % texts.length;
  return texts[index]!;
}
