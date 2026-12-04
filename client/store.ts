// The phone-side store (ADR 013): what Darsi keeps on the phone, in
// IndexedDB, so practice works without a connection.
//
// Every answer is saved on the phone the moment it's given, as "waiting",
// in its student's queue. Once the server has it, it becomes "synced" and
// stays on the phone, so progress can be shown offline. Each student's
// answers are kept apart: one student never sees another's.
//
// Example: Ahmad answers three questions offline, so three answers wait under
// Ahmad. Sara then signs in on the same phone; she has none waiting, and
// Ahmad's three stay until he signs in again with a connection.
import { openDB, type DBSchema, type IDBPDatabase } from "idb";

/**
 * The fields of an answer the store relies on. The practice screen's full
 * attempt record has these and more.
 */
export interface AttemptRecord {
  /** Made on the phone (a UUID), so the server stores each answer once. */
  id: string;
  studentId: string;
  /** When the student answered, by the phone's clock (ISO 8601, UTC). */
  answeredAt: string;
}

/** "waiting": only on this phone. "synced": the server has it. */
export type AttemptStatus = "waiting" | "synced";

interface AttemptRow {
  id: string;
  studentId: string;
  status: AttemptStatus;
  attempt: AttemptRecord;
}

interface DarsiDB extends DBSchema {
  attempts: {
    key: string;
    value: AttemptRow;
    indexes: { "by-student-status": [string, AttemptStatus] };
  };
  // Facts about this phone, one value per key.
  device: {
    key: "currentStudentId";
    value: string;
  };
}

export type Store = IDBPDatabase<DarsiDB>;

const DATABASE_NAME = "darsi";
// Raise it, with a step in `upgrade`, whenever the stores change.
const VERSION = 1;

/** Opens a new connection to the store, creating it on first use. */
export function openStore(): Promise<Store> {
  return openDB<DarsiDB>(DATABASE_NAME, VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const attempts = db.createObjectStore("attempts", { keyPath: "id" });
        attempts.createIndex("by-student-status", ["studentId", "status"]);
        db.createObjectStore("device");
      }
    },
  });
}

let connection: Promise<Store> | undefined;

/** The page's one connection to the store, opened on first use. */
export function getStore(): Promise<Store> {
  connection ??= openStore().catch((error: unknown) => {
    // Let the next call try again.
    connection = undefined;
    throw error;
  });
  return connection;
}

/**
 * Saves a new answer in its student's queue. Saving the same answer again
 * (a double tap, a retried save) changes nothing, and an answer the server
 * already has never goes back to waiting.
 */
export async function addAnswer(
  store: Store,
  attempt: AttemptRecord,
): Promise<void> {
  const tx = store.transaction("attempts", "readwrite");
  if ((await tx.store.getKey(attempt.id)) === undefined) {
    await tx.store.add({
      id: attempt.id,
      studentId: attempt.studentId,
      status: "waiting",
      attempt,
    });
  }
  await tx.done;
  notifyChange("answers");
}

/** A student's answers that the server doesn't have yet, oldest first. */
export async function waitingAnswers(
  store: Store,
  studentId: string,
): Promise<AttemptRecord[]> {
  const rows = await store.getAllFromIndex("attempts", "by-student-status", [
    studentId,
    "waiting",
  ]);
  return rows
    .map((row) => row.attempt)
    .sort((a, b) =>
      a.answeredAt < b.answeredAt ? -1 : a.answeredAt > b.answeredAt ? 1 : 0,
    );
}

/** How many of a student's answers are waiting to be sent. */
export function countWaiting(store: Store, studentId: string): Promise<number> {
  return store.countFromIndex("attempts", "by-student-status", [
    studentId,
    "waiting",
  ]);
}

/**
 * Marks the answers the server confirmed it has as synced, which takes them
 * out of the student's queue. Only that student's answers change, so a reply
 * about one student never touches another's.
 */
export async function markSynced(
  store: Store,
  studentId: string,
  ids: readonly string[],
): Promise<void> {
  const tx = store.transaction("attempts", "readwrite");
  for (const id of ids) {
    const row = await tx.store.get(id);
    if (row?.studentId === studentId && row.status === "waiting") {
      await tx.store.put({ ...row, status: "synced" });
    }
  }
  await tx.done;
  notifyChange("answers");
}

/** The student signed in on this phone, if any. */
export function currentStudentId(store: Store): Promise<string | undefined> {
  return store.get("device", "currentStudentId");
}

/**
 * Remembers who is signed in on this phone, or that nobody is. Signing a
 * student out keeps their queue, which is sent when they sign in again.
 */
export async function setCurrentStudent(
  store: Store,
  studentId: string | undefined,
): Promise<void> {
  if (studentId === undefined) {
    await store.delete("device", "currentStudentId");
  } else {
    await store.put("device", studentId, "currentStudentId");
  }
  notifyChange("student");
}

/**
 * What changed: "answers" when answers are saved or synced, "student" when
 * another student signs in or the student signs out.
 */
export type StoreChange = "answers" | "student";

// Changes made on this page, for the parts of the screen that show the store
// (the waiting count). Changes from another tab aren't announced.
const listeners = new Set<(change: StoreChange) => void>();

/** Calls `listener` after every change to the store; returns a way to stop. */
export function onStoreChange(
  listener: (change: StoreChange) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyChange(change: StoreChange): void {
  for (const listener of listeners) listener(change);
}
