import { useEffect, useState } from "react";

import { type Attempt, attemptSchema } from "@/domain/attempt";

import { latestRead } from "./latest-read";
import {
  type AttemptRecord,
  getStore,
  onStoreChange,
  type Store,
  studentAnswers,
} from "./store";

/**
 * Which of a student's answers to read. The diagnostic's are a few, where
 * practice may have thousands, so a screen that needs only those reads only
 * those.
 */
export type WhichAnswers = "diagnostic" | "all";

/**
 * The attempts in some of the store's records. A record that isn't one, such
 * as an older version's, is left out.
 */
export function attemptsIn(records: readonly AttemptRecord[]): Attempt[] {
  return records.flatMap((record) => {
    const parsed = attemptSchema.safeParse(record);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Whether a record is a diagnostic's, seen before checking the whole of it. */
function isDiagnostic(record: AttemptRecord): boolean {
  return (record as Partial<Attempt>).kind === "diagnostic";
}

/** A student's answers on the phone. */
export async function savedAnswers(
  store: Store,
  studentId: string,
  which: WhichAnswers,
): Promise<Attempt[]> {
  const records = await studentAnswers(store, studentId);
  return attemptsIn(which === "all" ? records : records.filter(isDiagnostic));
}

/**
 * Passes a student's answers to `show` now and after every change to the
 * store (an answer, here or in another tab, or answers a sync brought), until
 * the returned function is called. When the store can't be read, there are
 * none: the student can still open their lessons.
 */
export function watchSavedAnswers(
  studentId: string,
  which: WhichAnswers,
  show: (attempts: Attempt[]) => void,
  openStore: () => Promise<Store> = getStore,
): () => void {
  const reader = latestRead(
    async () => savedAnswers(await openStore(), studentId, which),
    (attempts) => show(attempts ?? []),
  );
  reader.refresh();
  const unsubscribe = onStoreChange(reader.refresh);
  return () => {
    unsubscribe();
    reader.stop();
  };
}

/**
 * A student's answers, kept up to date (see above); `undefined` while they're
 * being read, and while no student is given.
 */
export function useSavedAnswers(
  studentId: string | undefined,
  which: WhichAnswers,
): Attempt[] | undefined {
  const [read, setRead] = useState<{ of: string; attempts: Attempt[] }>();
  useEffect(() => {
    if (studentId === undefined) return;
    return watchSavedAnswers(studentId, which, (attempts) =>
      setRead({ of: studentId, attempts }),
    );
  }, [studentId, which]);
  // After a switch, the last student's answers aren't the new one's.
  return read !== undefined && read.of === studentId
    ? read.attempts
    : undefined;
}
