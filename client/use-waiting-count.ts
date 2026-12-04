import { useEffect, useState } from "react";

import { latestRead } from "./latest-read";
import {
  countWaiting,
  currentStudentId,
  getStore,
  onStoreChange,
  type Store,
} from "./store";

async function readWaitingCount(
  openStore: () => Promise<Store>,
): Promise<number | undefined> {
  const store = await openStore();
  const studentId = await currentStudentId(store);
  return studentId === undefined ? undefined : countWaiting(store, studentId);
}

/**
 * Passes the current student's waiting count to `show` now and after every
 * change to the store, until the returned function is called. `undefined`
 * means unknown: while the first read runs, when the store can't be read, and
 * when nobody is signed in on this phone.
 *
 * The store is read again after every change, and only the newest read
 * reaches the screen, so a slow read from before a change never shows an old
 * count. When the student changes, the count is also cleared at once: Ahmad's
 * count must not stay on screen while Sara's is being read. After a new
 * answer it isn't cleared, so the sync line doesn't blink.
 */
export function watchWaitingCount(
  show: (count: number | undefined) => void,
  openStore: () => Promise<Store> = getStore,
): () => void {
  const reader = latestRead<number | undefined>(
    () => readWaitingCount(openStore),
    show,
  );
  reader.refresh();
  const unsubscribe = onStoreChange((change) => {
    if (change === "student") show(undefined);
    reader.refresh();
  });
  return () => {
    unsubscribe();
    reader.stop();
  };
}

/** The current student's waiting count, kept up to date (see above). */
export function useWaitingCount(): number | undefined {
  const [count, setCount] = useState<number | undefined>();
  useEffect(() => watchWaitingCount(setCount), []);
  return count;
}
