import { useEffect, useState } from "react";

import { latestRead } from "./latest-read";
import {
  currentStudent,
  getStore,
  onStoreChange,
  type Store,
  type StoredStudent,
} from "./store";

/**
 * Who is signed in on this phone: the student, `null` for nobody, or
 * `undefined` while it's being read or when the store can't be read.
 */
export type CurrentStudent = StoredStudent | null | undefined;

/**
 * Passes the current student to `show` now and after every change of student
 * (on this page or in another tab), until the returned function is called.
 * Only the newest read reaches the screen.
 */
export function watchCurrentStudent(
  show: (student: CurrentStudent) => void,
  openStore: () => Promise<Store> = getStore,
): () => void {
  const reader = latestRead<StoredStudent | null>(
    async () => (await currentStudent(await openStore())) ?? null,
    show,
  );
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
