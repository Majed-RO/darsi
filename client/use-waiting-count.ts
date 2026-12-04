import { useEffect, useState } from "react";

import {
  countWaiting,
  currentStudentId,
  getStore,
  onStoreChange,
} from "./store";

/**
 * How many of the current student's answers are waiting to be sent, kept up
 * to date as answers are saved and sent. `undefined` while the store is being
 * read, and when nobody is signed in on this phone.
 */
export function useWaitingCount(): number | undefined {
  const [count, setCount] = useState<number>();

  useEffect(() => {
    let active = true;

    async function refresh() {
      const store = await getStore();
      const studentId = await currentStudentId(store);
      const waiting =
        studentId === undefined
          ? undefined
          : await countWaiting(store, studentId);
      if (active) setCount(waiting);
    }

    // If the store can't be opened, the count stays unknown and isn't shown.
    const refreshQuietly = () => void refresh().catch(() => {});
    refreshQuietly();
    const stop = onStoreChange(refreshQuietly);
    return () => {
      active = false;
      stop();
    };
  }, []);

  return count;
}
