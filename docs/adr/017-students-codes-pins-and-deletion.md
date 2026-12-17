# ADR 017: Students: personal sign-in codes, temporary PINs and complete deletion

- **Status:** Accepted
- **Date:** 2026-12-06; removing a deleted student from phones placed in ADR 015 on 2026-12-17

## Context

Students are children without an email address. A teacher adds each one to a class and hands them what they need to sign in on a phone. How a student then signs in (the PIN check, sessions, the app lock) is a separate decision, ADR 005. This one covers what comes before: the student's record, their sign-in code, the temporary PIN, the slip the teacher hands over, names, and deleting a student completely.

Arabic writes one name in several ways (أحمد and احمد, هدى and هدي, فائز and فايز), so two records can look like different names to the database and like the same child to a teacher.

ADR 011 shows every number in Arabic-Indic digits through the number component. Sign-in codes and PINs are different: they're codes, not amounts, and families copy and type them in Western digits, as they do verification codes and phone numbers.

## Decision

- **`Student`** belongs to a class and is deleted with it. A child in two classes has a record in each. It has a first name (`displayName`), the name's comparison key (`nameKey`), a sign-in code, a PIN hash, and the PIN state that sign-in uses (`pinIsTemporary`, `replacedTempPinHash`, `failedPinAttempts`, `lockedUntil`).
- **The sign-in code** (`domain/sign-in-code.ts`) is 8 random Western digits, unique across Darsi, and never changes. The server draws it with `crypto.randomInt`; a code that's already taken makes a new one, up to 5 times. A unique index and a CHECK (exactly 8 digits) keep the rule in the database. It's shown in two groups of four ("4829 1735"); a typed or pasted code is read whatever its digit script, spaces and invisible direction marks.
- **Codes and PINs on screen go through `ui/code-text.tsx`,** not the number component: Western digits inside `<bdi dir="ltr">`, so they read left to right inside right-to-left text. This is the one exception to ADR 011's rule for numbers. Typed codes and PINs still go through `toWesternDigits` before they're checked.
- **The temporary PIN** is 4 random digits, shown to the teacher once and never stored: only its hash is. Hashes use Node's `scrypt` with a random salt each, stored as `scrypt$N$r$p$salt$hash` so the parameters can change later (`server/pin-hash.ts`). A hash can't make a 4-digit PIN strong, since all 10,000 can be tried against it; at sign-in, the lockout protects the PIN (ADR 005). Resetting a PIN makes a new temporary one, clears the lockout and the replaced PIN's hash, and keeps the code.
- **The slip** shows the first name, the code, the temporary PIN, and the code again as a QR code and a link, `/sign-in#<code>`. The code sits after `#`, which browsers never send, so it stays out of request logs. The QR code is drawn as an SVG from `uqr`'s grid by `ui/qr-code.tsx`, black on white in both themes. The slip exists only in the Server Action's answer and the form's state: it goes on "Done", and when Next.js hides the page the teacher leaves (a `useLayoutEffect` cleanup), so neither a reload nor a return shows the PIN again.
- **Names** (`domain/student-name.ts`) are cleaned (invisible characters removed, spaces collapsed) and must be 1 to 30 characters. Two names are the same when their keys are: the key ignores spaces, punctuation, vowel marks and the tatweel, folds the alef forms to ا, ى and ئ to ي, ؤ to و, ة to ه, the Persian ی and ک to ي and ك, digits to Western, and Latin letters to lower case. A unique index on the class and the key enforces it, and a CHECK refuses an empty key. A refused name's message quotes the classmate's name as it's spelled in the class.
- **Deleting a student removes everything of theirs, or nothing.** Every table that holds a student's data references `Student` with `ON DELETE CASCADE`, so `deleteStudent` is one `DELETE`, scoped to the teacher's workspace, which the database applies in full or not at all.
- **Use cases** are in `server/students/students.ts`, each with an isolation case (ADR 006). No use case returns a PIN's hash, and a test checks every result for it. `isUniqueViolation` takes an index name, to tell a code clash from a name clash.

## Consequences

- A teacher can read a lost slip's code from the class page; a lost PIN needs a reset, which gives a new slip.
- The name key may join two names that are really different (a false clash): the teacher then adds a letter. It doesn't fold letters beyond the forms listed, or other scripts beyond case.
- Every new table that holds a student's data must declare the cascade, or deleting a student fails on its foreign key, or leaves data behind if the table has none. The deletion test grows with each such table.
- `isUniqueViolation` reads the index name from Prisma's driver adapter error. A Prisma update that moves it makes the code clash test fail, not the app silently.
- Whether a QR code scans is checked on a real phone; the tests check that the code holds the right link.
- A deleted student's data leaves each phone that held them through the students check ([ADR 015](015-immutable-attempts-and-the-sync.md)), the next time Darsi opens there online, waiting answers included.
