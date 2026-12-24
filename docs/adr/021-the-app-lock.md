# ADR 021: The app lock: the student's PIN on every opening, checked on the phone

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

A student's session lasts 180 days ([ADR 005](005-student-sign-in.md)), so practice opens without a connection and without typing a code each time. The phones are often shared by a family, though, and without a lock whoever picks one up finds the last student's practice open. They could read the student's progress, or answer in their place, which would make their level wrong.

Only the student may open their own space, so the lock asks for the PIN the student chose. It must work offline, like the rest of the practice app ([ADR 013](013-limited-offline.md)), and it must not get in the way: a child who looks at another app for a minute, or reloads the page, shouldn't type a PIN again, and a round must not be lost.

ADR 005 already keeps a hash of the PIN on the phone for this. Nothing checked it until now.

## Decision

### When it asks

- **On every opening:** a new tab, or the installed app opened after being closed, with or without a connection.
- **After 10 minutes without use,** in the middle of a round too. Use is what the student does: a touch, a key, the mouse's wheel. The first touch after a longer pause locks Darsi; it doesn't extend the opening.
- **Not after a reload, nor on the way back from another app,** within those 10 minutes, and not right after signing in, where the PIN was just typed.
- **Pages about Darsi itself** (the guide, installing, about, contact) open without a PIN: they're the same for everyone.

### How it works

- **An opening belongs to its tab, and to one sign-in.** The student's ID, the time they signed in and the time of the last use are in the tab's session storage, which survives a reload and goes when the tab is closed. After a sign-in in another tab, this one asks for a PIN: the new student's after a switch, and the new one when the same student signed in again after a reset. If the browser refuses session storage, the page remembers the opening itself, and a reload asks again.
- **The rules are pure** (`domain/app-lock.ts`, with the PIN rules of `domain/pin.ts`); `client/app-lock.ts` follows the time with a timer, and checks it again when the page is back in sight, since a phone stops a hidden page's timers.
- **The PIN is checked on the phone alone,** against the hash the sign-in left there. A PIN reset is noticed at the next connection, by the sync's `401`, which opens the sign-in page even when no answer is waiting. Until then, offline, the old PIN still opens Darsi.
- **Wrong PINs follow the sign-in's rule:** 5 in a row lock the student out for 15 minutes, and from the 3rd on, the lock says how many tries are left and how to get a new slip. The count is kept in the student's record on the phone, so closing Darsi doesn't start it again, and one student's wrong PINs don't lock out another. It's saved before the answer is shown. The PIN is checked first, which takes a moment, and then the count is read, changed and saved in one step of the phone's storage, so PINs typed in several tabs at once all count; if the student signed in again meanwhile, the PIN is checked again, against the new hash. The lock shows the count from the record, so a lockout appears in every open tab. The right PIN clears the count, and so does a new sign-in, where the server checked the PIN.
- **The student's screen isn't there until the PIN is typed.** When Darsi locks again later, the screen stays in the page, hidden, and comes back as it was: the same question, the hints already shown, the digits already typed. A round keeps nothing but its answers ([ADR 019](019-practice-rounds.md)), so one that was taken away would start again.
- **The lock covers the screens only.** Behind it, waiting answers are still sent, and an ended session or a deleted student is still noticed ([ADR 015](015-immutable-attempts-and-the-sync.md)).
- **The way out is the sign-in page:** "switch student" leads to the phone's list, which needs a connection, so offline the lock says so. If the phone can't check a PIN at all (its storage can't be read, or the hash is unknown), the lock says so and leads there too.
- **The lock and the sign-in page share their PIN step** (`app/(student)/digits-step.tsx`), so both ask and answer in the same words.

## Consequences

- On a shared phone, a student's practice opens with their PIN only, and nobody answers in their place by accident.
- A student who forgets their PIN can't practise until their teacher resets it and they sign in with a connection. Any other way in would also be a way in for someone else.
- **It stops casual access, not someone technical with the phone in hand.** They can read the phone's storage, where the answers aren't encrypted, and try all 10,000 PINs against the hash. The name in the header, and the number of answers waiting to be sent, show without a PIN.
- **The times come from the phone's clock,** so changing it gets around the 10 minutes and the lockout. A clock moved back never keeps a student out for days: a last use in the future locks, and a lockout that would last longer than 15 minutes is over. Corrections under a minute are ignored.
- The lockout on the phone and the one on the server are separate, so a student locked out at the lock can still sign in with their PIN on the sign-in page, with the server's own 5 tries.
- A browser that brings back a closed tab may bring back its session storage. Within the 10 minutes, that tab opens without a PIN.
- A teacher's reset, a deletion or a switch of student works on a locked phone as on an open one.
