import { useEffect, useState } from "react";

import { latestRead } from "./latest-read";
import {
  currentStudent,
  getStore,
  onStoreChange,
  type Store,
  type StoredStudent,
} from "./store";

/** The store couldn't be read, so who is signed in isn't known. */
export const UNREADABLE = "unreadable";

/**
 * Who is signed in on this phone: the student, `null` for nobody,
 * `UNREADABLE` when the store can't be read, or `undefined` while it's being
 * read.
 */
export type CurrentStudent =
  StoredStudent | null | typeof UNREADABLE | undefined;

/**
 * Passes the current student to `show` now and after every change of student
 * (on this page or in another tab), until the returned function is called.
 * Only the newest read reaches the screen.
 */
export function watchCurrentStudent(
  show: (student: CurrentStudent) => void,
  openStore: () => Promise<Store> = getStore,
): () => void {
  const reader = latestRead<CurrentStudent>(async () => {
    try {
      return (await currentStudent(await openStore())) ?? null;
    } catch {
      return UNREADABLE;
    }
  }, show);
  reader.refresh();
  const unsubscribe = onStoreChange((change) => {
    if (change !== "answers") reader.refresh();
  });
  return () => {
    unsubscribe();
    reader.stop();
  };
}

/** The current student, kept up to date (see above). */
export function useCurrentStudent(): CurrentStudent {
  const [student, setStudent] = useState<CurrentStudent>();
  useEffect(() => watchCurrentStudent(setStudent), []);
  return student;
}
