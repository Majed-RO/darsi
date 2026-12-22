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

/**
 * A student's diagnostic answers on the phone. Only these are checked: a
 * student has a few of them, and may have thousands of practice answers.
 */
export async function diagnosticAnswers(
  store: Store,
  studentId: string,
): Promise<Attempt[]> {
  const records = await studentAnswers(store, studentId);
  return attemptsIn(records.filter(isDiagnostic));
}

/**
 * Passes a student's diagnostic answers to `show` now and after every change
 * to the store (an answer, here or in another tab, or answers a sync brought),
 * until the returned function is called. When the store can't be read, there
 * are none: the student can still open their lessons.
 */
export function watchDiagnosticAnswers(
  studentId: string,
  show: (attempts: Attempt[]) => void,
  openStore: () => Promise<Store> = getStore,
): () => void {
  const reader = latestRead(
    async () => diagnosticAnswers(await openStore(), studentId),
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
 * A student's diagnostic answers, kept up to date (see above); `undefined`
 * while they're being read, and while no student is given.
 */
export function useDiagnosticAnswers(
  studentId: string | undefined,
): Attempt[] | undefined {
  const [read, setRead] = useState<{ of: string; attempts: Attempt[] }>();
  useEffect(() => {
    if (studentId === undefined) return;
    return watchDiagnosticAnswers(studentId, (attempts) =>
      setRead({ of: studentId, attempts }),
    );
  }, [studentId]);
  // After a switch, the last student's answers aren't the new one's.
  return read !== undefined && read.of === studentId
    ? read.attempts
    : undefined;
}
