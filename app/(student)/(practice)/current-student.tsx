"use client";

import { LogIn, LogOut, User } from "lucide-react";

import { UNREADABLE, useCurrentStudent } from "@/client/use-current-student";
import { useOnline } from "@/client/use-online";
import { ar } from "@/messages/ar";

// Who is practising, always at the top of the practice app, so a student on
// a shared phone sees whose practice it is; the way to switch student is in
// the side menu. Switching opens the sign-in page with `?switch`, which
// signs the student out there: offline, the page doesn't open and nothing
// changes, so a student can't be signed out without a way to sign in again.
//
// Plain links, not Next.js's: the sign-in page must open as a new page every
// time (see its sign-in-flow.tsx), and it isn't kept on the phone, so a
// prefetch would only fail offline. The practice app can't import server/
// (ADR 002), so the addresses are written here; they're the sign-in page's
// (server/auth/routes.ts).
export const SWITCH_STUDENT = "/sign-in?switch";
export const SIGN_IN = "/sign-in";

/** The menu's icons. */
const ICON = "size-5 shrink-0 text-muted-foreground";

export function CurrentStudent() {
  const student = useCurrentStudent();
  const text = ar.practice.student;

  if (student === undefined) return null;
  // Nobody, or not known: the way to sign in is always there. When the
  // student isn't known, it signs out whoever the phone may still name, so
  // the sign-in page can't send the student straight back here.
  if (student === null || student === UNREADABLE) {
    return (
      <p className="flex flex-wrap items-center gap-x-3 text-sm">
        <span className="text-muted-foreground">
          {student === null ? text.nobody : text.unreadable}
        </span>
        <a
          href={student === null ? SIGN_IN : SWITCH_STUDENT}
          className="font-medium underline"
        >
          {text.signIn}
        </a>
      </p>
    );
  }
  return <p className="text-sm font-medium">{student.displayName}</p>;
}

/** The end of the side menu: who is signed in, with the way out. */
export function StudentAccount() {
  const student = useCurrentStudent();
  const online = useOnline();
  const text = ar.practice.student;

  if (student === undefined) return null;
  const known = student !== null && student !== UNREADABLE;
  const row = "flex min-h-12 items-center gap-3 rounded-lg px-3 font-medium";
  return (
    <div className="flex flex-col">
      {known && (
        <p className={row}>
          <User aria-hidden="true" className={ICON} />
          {student.displayName}
        </p>
      )}
      {known && !online ? (
        // The sign-in page wouldn't open.
        <p className="px-3 py-2 text-sm text-muted-foreground">
          {text.signOutOffline}
        </p>
      ) : (
        <a
          href={student === null ? SIGN_IN : SWITCH_STUDENT}
          className={`${row} hover:bg-muted`}
        >
          {known ? (
            <LogOut aria-hidden="true" className={ICON} />
          ) : (
            <LogIn aria-hidden="true" className={ICON} />
          )}
          {known ? text.signOut : text.signIn}
        </a>
      )}
    </div>
  );
}
