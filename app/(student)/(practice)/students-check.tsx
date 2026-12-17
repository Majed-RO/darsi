"use client";

import { useEffect } from "react";

import { keepStudentsChecked } from "@/client/students-check";

import { SIGN_IN } from "./current-student";

// Asks the server which of the students stored on this phone still exist
// while the practice app is open (client/students-check.ts): when it opens,
// and when the connection returns. Everything of a student a teacher deleted
// leaves the phone, waiting answers too. When that's the signed-in student,
// the sign-in page opens, as a new page (see current-student.tsx), on the
// phone's list of students or, with nobody left, the code screen. Shows
// nothing itself.
export function StudentsCheck() {
  useEffect(
    () =>
      keepStudentsChecked({
        onCurrentRemoved: () => window.location.replace(SIGN_IN),
      }),
    [],
  );
  return null;
}
