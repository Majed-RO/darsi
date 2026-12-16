"use client";

import { useEffect } from "react";

import { noteSessionEnded } from "@/client/session-ended";
import { keepSynced } from "@/client/sync";
import { UNREADABLE, useCurrentStudent } from "@/client/use-current-student";

import { SWITCH_STUDENT } from "./current-student";

// Sends the current student's waiting answers to the server while the
// practice app is open (client/sync.ts): when it opens, when the phone comes
// back online, and after each round. Shows nothing itself: the sync line
// shows the waiting count.
//
// When the session has ended (the teacher reset the PIN, or the student was
// deleted), the answers stay on the phone and the sign-in page opens with
// `?switch`, which forgets the phone's current student: without it, the page
// would send the student straight back here. Signing in again sends them.
// The page is told whose session ended (client/session-ended.ts), so it never
// signs out a student who signed in meanwhile in another tab.
export function AnswerSync() {
  const student = useCurrentStudent();
  const studentId =
    student === undefined || student === null || student === UNREADABLE
      ? undefined
      : student.id;

  useEffect(() => {
    if (studentId === undefined) return;
    return keepSynced(studentId, {
      onSignedOut: () => {
        noteSessionEnded(studentId);
        window.location.replace(SWITCH_STUDENT);
      },
    });
  }, [studentId]);

  return null;
}
