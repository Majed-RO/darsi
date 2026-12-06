# ADR 011: Digits and negative numbers

- **Status:** Accepted; for sign-in codes and PINs, superseded by [ADR 017](017-students-codes-pins-and-deletion.md)
- **Date:** 2026-12-03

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
- **What mathematics draws left to right**, like a number line, sets `dir="ltr"` on its own container. The numbers inside still go through the component.
- **Tests** cover each layer:
  - Property tests with `fast-check`: conversion is idempotent, changes only digits, and every safe integer reads back unchanged.
  - A unit test of the component's markup.
  - An end-to-end test that measures where Chrome actually draws the minus sign, on the left-to-right number line, and the order of the line.
  - A check by hand on a real low-end Android phone.

## Consequences

- The server and the phone show exactly the same text for a number, whatever their ICU version.
- A negative number looks the same everywhere it appears, as in the school books, and the end-to-end test would catch a change in the rendering itself.
- An expression is laid out right to left by the page itself, with each number going through the component. The exact markup is chosen when the first expression is shown.
- A sentence that contains a number can't be a plain string: it's composed with the component. The messages file gets small functions for this when the first such sentence appears.
- The minus sign is the hyphen minus, the character phone keypads type. If it looks too short in the font on a real phone, only `formatInteger` changes.
- Only whole numbers are supported. Decimals or fractions would need a new decision.
- Minus signs typed in other forms (such as `−`) are normalized where answers are checked, not here.
