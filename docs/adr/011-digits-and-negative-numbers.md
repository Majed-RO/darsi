# ADR 011: Digits and negative numbers

- **Status:** Accepted; for sign-in codes and PINs, superseded by [ADR 017](017-students-codes-pins-and-deletion.md)
- **Date:** 2026-12-03; expressions and the subtraction sign added on 2026-12-10; number lines in practice questions added on 2026-12-15; their bubbles kept inside the drawing on 2026-12-16

## Context

Students read numbers in Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩) in their school books, and Darsi should show numbers the same way. What they type depends on the phone: Arabic-Indic, Persian (۰۱۲۳۴۵۶۷۸۹, where 4, 5 and 6 look different) or Western digits (0123456789).

The school books write negative numbers the right-to-left way:

- A negative number on its own has its minus sign on the right: negative five is written ٥-.
- An expression reads right to left, and every minus sign sits on the right of its number: negative five plus three equals negative two is written ٢- = ٣ + ٥-.
- A number line still runs left to right, with the negatives on the left, and each label keeps its minus on the right.

In reading order the minus always comes first ("-٥"). Where the browser draws it depends on the direction around it: in a right-to-left paragraph it lands on the right, but inside anything that runs left to right (the number line, a phrase in Latin script) it moves to the left. A number that is right in one place would be wrong in another.

`Intl.NumberFormat` could format the digits, but its Arabic output depends on the ICU and CLDR versions inside Node and inside each phone's browser. The default digits change between locales and versions, and the minus sign comes with an invisible Arabic letter mark. The server and the phone could render different text for the same number, which breaks hydration and makes tests brittle.

## Decision

- **`domain/digits.ts`** converts digits with a hand-written mapping. Each script's digits are ten consecutive code points, so a digit's value is its distance from that script's zero. It doesn't use `Intl`.
  - `toWesternDigits(text)` runs on typed input (a PIN, a class code, an answer) before it's checked.
  - `toArabicIndicDigits(text)` converts for display.
  - `formatInteger(value)` formats a whole number for display: Arabic-Indic digits, with a hyphen minus first in reading order for a negative number (the text "-٥"). It throws on anything that isn't a safe integer, because Darsi's numbers are whole numbers.
  - Both conversions change only digits and keep every other character in place.
- **`ui/number-text.tsx` is the only way to show a number.** `<NumberText value={-5} />` renders `<bdi dir="rtl">-٥</bdi>`, which is drawn ٥-. The `bdi` element isolates the number and fixes its direction to right to left, so the minus sign stays on the right wherever the number appears, and the text around it isn't reordered. Every number is isolated, positive or not, so there's one rule to remember. Message texts never contain numbers.
- **`ui/math-text.tsx` is the only way to show an expression** (added 2026-12-10). It takes the expression's tokens in reading order, as lessons compile them ([ADR 007](007-content-as-files.md)), and renders them in one `<bdi dir="rtl">`, so the first one is drawn rightmost; every number inside goes through `NumberText`. Brackets and `<` `>` are mirrored by the browser in right-to-left text, which keeps their meaning.
- **Subtraction is drawn with its own sign,** longer and heavier than a negative number's hyphen minus: the minus sign `−` (U+2212), in bold. The school books make the same distinction, which keeps `٥- − ٦` readable without brackets. The glyph was chosen by comparing candidates on a real low-end phone, and it's one constant (`SUBTRACTION_SIGN`).
- **What mathematics draws left to right**, like a number line, sets `dir="ltr"` on its own container. The numbers inside still go through the component.
- **Number lines in practice questions** (added 2026-12-15) are drawn by `ui/number-line.tsx` from a template's drawing ([ADR 007](007-content-as-files.md)), in such a container. An SVG draws the line in navy with open arrowheads at both ends, the ticks, the points and the arcs, all dashed: a move in purple with an arrowhead at its end, the point it ends at in purple too, and every other point and arc in blue. When the ticks are more than 1 apart, small unlabelled marks show the whole numbers between them, so a student sees there's a number there and can count to it; they're drawn only on a line that spans at most 45 (`MAX_MARKED_SPAN` in `domain/number-line.ts`), where two whole numbers are at least 6 of the drawing's 320 units apart (about 6 px on a phone, which a test checks), so each mark always means one, and a line by tens has none. The rule is in the domain because a point that hides its number may sit on a small mark, and filling a drawing checks that. Every number (each tick's, under the line; a point's, in a bubble above it; and an arc's length, in a bubble above its top) is a `NumberText` laid over the SVG at the same place, in percent of its box, so each negative's minus stays on the right of its digits there too. A point that shows its number shows it in its bubble even on a tick, whose number stays under the line; a point that hides its number has no bubble and hides its tick's. A point's bubble goes beside the feet of its arcs, on the other side, so no arc crosses it; a point with arcs leaving both ways has its bubble under the line, in its tick's number's place. No bubble leaves the drawing (added 2026-12-16): a bubble that wouldn't fit beside its point, on or near the line's first or last tick, goes under the line, and then every bubble beside its arcs in that drawing does too, so a number and its opposite look alike (a negative's minus alone can make its bubble too wide); bubbles under the line that would overlap go in rows, the first being the ticks' numbers' row and each next one lower, and the drawing grows by each row; a tick's number that a bubble in its row would cover isn't drawn; and a bubble centred on a point or an arc's middle is moved inward as far as it would stick out. Widths are estimated on the wide side, for the smallest box a drawing has (in a hint on a 360 px screen), and a property test checks every bubble of random drawings against them: inside the drawing, and no two under the line overlapping. Each arc rises nearly upright from just above its points to a top above the bubbles. Its length is counted in units, as the school books label their arcs ("٧ وحدات", "وحدتان", with Arabic's plural forms). Lengths whose bubbles would overlap go in rows, each centred above its arc's middle unless that takes it past the drawing's edge, a shorter arc's nearer the arcs, and the drawing grows by each row. The strokes are thin and the numbers of medium weight, so the drawing stays light under its text. The ticks' numbers are drawn smaller when they would touch (`crowded`), as on a line from -60 to 60 by 10. The drawing is at most 24rem wide, so its numbers keep the text's size.
- **A number line is described for screen readers,** since its numbers can't be read in order from the picture: the box has `role="img"` and a description generated from the drawing, with phrases from the messages file, such as "خط الأعداد من سالب ١٠ إلى ١٠، بين كل علامتين ٢. نقطة عند ٤. سهم من ٤ إلى سالب ٣، طوله ٧ وحدات." A negative is said "سالب ٣", and a point that hides its number "نقطة دون رقم". So a "which number is marked?" question can't be answered by ear: an accepted limit for now, which only a decision of its own would lift.
- **Tests** cover each layer:
  - Property tests with `fast-check`: conversion is idempotent, changes only digits, and every safe integer reads back unchanged.
  - Unit tests of both components' markup.
  - End-to-end tests that measure where Chrome actually draws things, in a lesson with negative numbers: each minus sign on the right of its digits, the first number of an expression rightmost, and subtraction wider than a negative's minus. (Until 2026-12-10 they measured a temporary number line.) Since 2026-12-15 they also measure a practice question's number line on a phone's screen: its ticks' numbers from left to right, each negative's minus on the right of its digits, the drawing within the screen, and its description.
  - A check by hand on a real low-end Android phone.

## Consequences

- The server and the phone show exactly the same text for a number, whatever their ICU version.
- A negative number looks the same everywhere it appears, as in the school books, and the end-to-end test would catch a change in the rendering itself.
- Every expression is drawn the same way, in lessons now and in questions, hints and worked solutions later, because they all go through `MathText`.
- A sentence that contains a number can't be a plain string: it's composed with the component. The messages file gets small functions for this when the first such sentence appears.
- The minus sign is the hyphen minus, the character phone keypads type. If it looks too short in the font on a real phone, only `formatInteger` changes.
- Only whole numbers are supported. Decimals or fractions would need a new decision.
- Minus signs typed in other forms (such as `−`) are normalized where answers are checked, not here.
