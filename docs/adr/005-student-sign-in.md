# ADR 005: Student sign-in with a personal code and a PIN the student chooses

- **Status:** Accepted; the app lock it left for later is [ADR 021](021-the-app-lock.md)
- **Date:** 2026-12-07

## Context

Students are children without an email address, so Clerk (ADR 004) doesn't fit them, and the student pages must never load it. Each student already has a personal sign-in code and a temporary PIN on the slip their teacher hands over (ADR 017). The phones are often shared by a family, and their connection drops.

Only the student may open the student's space: an adult who handed over the temporary PIN must not end up knowing the real one. The temporary PIN is a handover, not a way in, and if someone else uses it first, the student should find out.

A 4-digit PIN can be guessed. Whoever has a student's code can try PINs, so wrong tries must be limited, and counted correctly even when they arrive at the same moment.

## Decision

- **Sign-in, step by step** (`/sign-in`, online only, never kept on the phone):
  1. The code: from the slip's link (`/sign-in#<code>`, read by the page, then removed from the address), typed on Darsi's keypad, or pasted in Western, Arabic-Indic or Persian digits (ADR 011). The server answers with the student's first name only; an unknown code gets a message and nothing else.
  2. The PIN screen greets the student by first name, so a mistyped code or a swapped slip shows before a PIN is tried.
  3. With the temporary PIN, the student chooses a PIN of their own, typed twice. It can't be the temporary one, and the 24 easiest PINs (four equal digits, straight runs up or down) are refused, because someone guessing tries them first.
  4. A session starts, and the phone remembers the student.
- **Darsi's keypad** (`ui/code-input.tsx`): Western digits, laid out left to right like a phone's dialer, in a real input with `inputMode="none"`, so the phone's keyboard stays closed while pasting and a computer's keyboard still work. A step sends itself once all its digits are typed.
- **The rules are pure** (`domain/pin.ts`): 5 wrong PINs in a row lock the student out for 15 minutes, and the count starts again when the lockout ends. Tries during a lockout aren't checked or counted. A right PIN starts the count again. From the 3rd wrong PIN on, the student is told how many tries are left. The time is passed in.
- **The use cases** (`server/auth/student-sign-in.ts`) take only what the student typed, never an ID from the browser:
  - Every PIN check runs in a transaction that first locks the student's row (`SELECT … FOR UPDATE`), so two requests at the same moment are checked one after the other and no wrong PIN goes uncounted. A teacher's PIN reset locks the row the same way, so it never hands out a PIN the student is choosing at that moment.
  - A temporary PIN opens no session. The PIN the student chooses replaces it in one conditional update, "only if the PIN is still temporary and still this hash", in the same transaction as the new session, so of two requests using the same temporary PIN for different new PINs, only one gets a session. The same choice sent again (its answer lost on the way) signs the student in, because its new PIN is now theirs. Any other new PIN sent with the replaced temporary PIN is a guess at the student's PIN, and counts as a wrong one, since whoever handed over the slip knows that temporary PIN.
  - The replaced temporary PIN's hash is kept. Typing it again tells the student "already replaced; if you didn't choose a new PIN yourself, tell your teacher", and doesn't count as a wrong PIN. A reset forgets it.
  - The sign-in page's Server Actions pass the typed values on. The practice app still has none, because a copy kept on a phone would break after a deployment; the sign-in page is never kept, so its actions can't go stale.
- **Sessions** (`StudentSession`): a random 32-byte token in a cookie, and only its SHA-256 hash in the database, checked by a constraint. A session lasts 180 days, because on a shared phone the protection is meant to be an app lock that asks for the PIN on every opening, not a short session. The app lock comes in a later change; this one only stores what it will check (below). It ends earlier on a PIN reset (all the student's sessions, in the reset's transaction), on "Switch student", or when another student signs in on the same phone. Deleting a student deletes their sessions by cascade (ADR 017).
- **The cookie** is `__Host-darsi-session`: HttpOnly, Secure, `SameSite=Strict`, `Path=/`. The page's JavaScript never sees the token. The slip's link opens the sign-in page, which doesn't need the cookie, so `Strict` costs nothing.
- **On the phone** (`client/store.ts`, version 2): each student who signed in is remembered with their ID, code, first name, class name and a hash of their PIN for the app lock. That hash is made on the phone from the PIN just typed, with PBKDF2-SHA256 (Web Crypto, 100,000 iterations, a random salt, `client/pin-lock-hash.ts`); the server's hash never leaves the server. After switching student, a student taps their name in the phone's list (which adds the class name when two names match, and shows each student's waiting answers) and goes straight to the PIN screen. If the phone can't save a student after the server signed them in, the PIN screen asks again, where the PIN just typed now works.
- **Upgrading the phone's store:** a page of an older version that keeps the store open stops the upgrade, and pages made before version 2 never let go. The new page doesn't wait silently: it asks the student to close Darsi's other tab or the installed app. From version 2 on, a page lets go as soon as a newer version asks.
- **Moving between the sign-in page and the practice app is a full page load,** not the router's navigation. Next.js keeps a page it leaves hidden in memory with its state, so the sign-in page would come back on the PIN screen, with the PINs just typed. "Switch student" opens `/sign-in?switch`, which signs the student out on the server, then on the phone; offline, that page doesn't open and nothing changes, and if the server can't be reached, the phone keeps its student. The sign-in page sends a student who is already signed in on the phone to the practice app.
- **Other tabs hear of changes** to the phone's store through a `BroadcastChannel`, open only while a page has listeners. A switch in one tab updates the practice app's student and sync line in the others. This lifts ADR 013's limit on other tabs. Signing in and out runs in one tab at a time (the browser's Web Locks, `client/one-tab-at-a-time.ts`): the server keeps one session per phone, so the sign-in that finishes last there must also be the last to set the phone's current student.

## Consequences

- A child needs the code once per phone; after that, a name and a PIN.
- A 4-digit PIN is still weak. With 5 tries every 15 minutes, someone with a student's code finds the PIN in about ten days of steady guessing on average, and can lock the student out on purpose. There's no limit on wrong codes yet. Both are accepted for a small, supervised test and must be reviewed before real use beyond it.
- Whoever holds a temporary PIN can use it before the student and choose, so know, the real PIN. The "already replaced" message makes that visible; it can't prevent it until a student has an identity of their own.
- Until the app lock exists, nothing stops someone who picks up the phone from opening the remembered student's practice app. That's accepted while the practice app holds little and the test stays on supervised phones; the app lock must exist before any real use beyond them.
- Once it exists, the app lock's hash on the phone can be tried against all 10,000 PINs by someone who reads the phone's storage. It will stop casual access on a shared phone, not someone technical with the phone in hand.
- Each PIN check costs an `scrypt` hash (two for a wrong PIN that isn't the replaced temporary one), while the student's row is locked. That's tens of milliseconds, and only one student's sign-ins wait.
- Nothing uses the session yet: the sync endpoint will be its first reader, and it will answer an ended session with `401`.
- The practice app's links to the sign-in page are plain links, and the sign-in page reloads the practice app: a little slower than the router, and the practice app comes from the phone's copy anyway.
