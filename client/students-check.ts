import {
  type CheckedStudent,
  checkedStudentSchema,
  MAX_CHECKED_STUDENTS,
  STUDENTS_CHECK_VERSION,
  type StudentsCheckRequest,
  studentsCheckResponseSchema,
} from "@/domain/students-check";

import {
  isConnectionLost,
  noteConnectionLost,
  whenReachable,
} from "./connection";
import { getStore, removeStudents, type Store, storedStudents } from "./store";
import { runWhenConnected } from "./when-connected";

// The phone's side of the students check (ADR 015): asks the server which of
// the students stored on this phone still exist, and removes everything of
// the others, whom a teacher deleted: their answers, waiting ones too, their
// record with the app lock's hash and, if one of them is signed in, the
// phone's current student. Nothing is removed unless the server answered:
// offline, or on any error, the phone keeps everything.
//
// Example: Ahmad and Sara both have answers waiting on a phone that's
// offline, and the teacher deletes them. When the connection returns, the
// server answers that neither exists, and the phone forgets them both.

/** The students check's address: a Route Handler, stable across deployments. */
export const STUDENTS_CHECK_URL = "/api/students/check";

export type StudentsCheckOutcome =
  /** The server answered; `removedCurrent` if the signed-in student was removed. */
  | { removedCurrent: boolean }
  /** The server couldn't be reached: nothing was removed. */
  | "offline"
  /** The server answered with an error: nothing was removed. */
  | "failed";

/**
 * Asks about every student stored on this phone, a group at a time, and
 * removes those the server says no longer exist. A group the server doesn't
 * answer removes nothing, and ends the check; the next check asks again.
 * When an earlier group removed the signed-in student, that's what the
 * check says, since it's what the screen must follow.
 */
export async function checkStudents(
  store: Store,
  send: typeof fetch = fetch,
): Promise<StudentsCheckOutcome> {
  // A record the server would refuse is left alone rather than block the
  // others; the phone never stores one.
  const students = (await storedStudents(store)).flatMap(
    ({ id, signInCode }): CheckedStudent[] => {
      const parsed = checkedStudentSchema.safeParse({ id, code: signInCode });
      return parsed.success ? [parsed.data] : [];
    },
  );
  let removedCurrent = false;
  for (let i = 0; i < students.length; i += MAX_CHECKED_STUDENTS) {
    const group = students.slice(i, i + MAX_CHECKED_STUDENTS);
    const existing = await ask(group, send);
    if (typeof existing === "string") {
      return removedCurrent ? { removedCurrent } : existing;
    }
    const gone = group
      .map(({ id }) => id)
      .filter((id) => !existing.includes(id));
    const removed = await removeStudents(store, gone);
    removedCurrent ||= removed.removedCurrent;
  }
  return { removedCurrent };
}

/** Which of `group` still exist, or why the server didn't say. */
async function ask(
  group: CheckedStudent[],
  send: typeof fetch,
): Promise<string[] | "offline" | "failed"> {
  const request: StudentsCheckRequest = {
    version: STUDENTS_CHECK_VERSION,
    students: group,
  };
  let response: Response;
  try {
    response = await whenReachable(() =>
      send(STUDENTS_CHECK_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      }),
    );
  } catch (error) {
    if (!isConnectionLost(error)) throw error;
    noteConnectionLost();
    return "offline";
  }
  if (!response.ok) return "failed";
  const answer = studentsCheckResponseSchema.safeParse(
    await response.json().catch(() => undefined),
  );
  return answer.success ? answer.data.existing : "failed";
}

/**
 * Checks the phone's students while a page is open: at once, and whenever
 * the phone comes back online or the server can be reached again. When the
 * signed-in student is removed, `onCurrentRemoved` is called. Returns a way
 * to stop.
 */
export function keepStudentsChecked({
  onCurrentRemoved,
  check = async () => checkStudents(await getStore()),
}: {
  onCurrentRemoved?: () => void;
  check?: () => Promise<StudentsCheckOutcome>;
} = {}): () => void {
  const runner = runWhenConnected(async (self) => {
    const outcome = await check();
    if (typeof outcome === "object" && outcome.removedCurrent) {
      if (!self.stopped) onCurrentRemoved?.();
    }
  });
  return () => runner.stop();
}
