import { useEffect, useState } from "react";

import { latestRead } from "./latest-read";
import {
  countWaiting,
  currentStudentId,
  getStore,
  onStoreChange,
} from "./store";

async function readWaitingCount(): Promise<number | undefined> {
  const store = await getStore();
  const studentId = await currentStudentId(store);
  return studentId === undefined ? undefined : countWaiting(store, studentId);
}

/**
 * How many of the current student's answers are waiting to be sent, kept up
 * to date as answers are saved and sent. `undefined` while the store is being
 * read, when it can't be read, and when nobody is signed in on this phone.
 */
export function useWaitingCount(): number | undefined {
  const [count, setCount] = useState<number | undefined>();

  useEffect(() => {
    // The store is read again after every change. Only the newest read
    // reaches the screen, so a slow read from before a change never shows an
    // old count, such as the previous student's after a switch.
    const reader = latestRead<number | undefined>(readWaitingCount, setCount);
    reader.refresh();
    const unsubscribe = onStoreChange(reader.refresh);
    return () => {
      unsubscribe();
      reader.stop();
    };
  }, []);

  return count;
}
