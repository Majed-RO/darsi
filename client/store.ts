// The phone-side store (ADR 013): what Darsi keeps on the phone, in
// IndexedDB, so practice works without a connection.
//
// Every answer is saved on the phone the moment it's given, as "waiting",
// in its student's queue. Once the server has it, it becomes "synced" and
// stays on the phone, so progress can be shown offline. The sync also brings
// back the student's answers this phone doesn't have, given on another
// phone, as "synced". Each student's answers are kept apart: one student
// never sees another's.
//
// Example: Ahmad answers three questions offline, so three answers wait under
// Ahmad. Sara then signs in on the same phone; she has none waiting, and
// Ahmad's three stay until he signs in again with a connection.
//
// The phone also remembers each student who signed in on it, so after
// switching student they tap their name instead of typing their code again
// (ADR 005).
import { openDB, type DBSchema, type IDBPDatabase } from "idb";

import type { ContentPlace } from "@/domain/content";
import type { PinLockout } from "@/domain/pin";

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
  /**
   * When the server received it, by the server's clock (ISO 8601, UTC): known
   * once a sync brought it back from the server.
   */
  receivedAt?: string;
}

/** A student who signed in on this phone. */
export interface StoredStudent {
  id: string;
  signInCode: string;
  /** The first name, which the phone's list of students shows. */
  displayName: string;
  /** Shown in the list only when two students share a name. */
  className: string;
  /**
   * The content of their class's subjects, as sent at sign-in: the practice
   * app shows only these. Missing for a student who signed in before the
   * phone was sent them, who's asked to sign in once more.
   */
  subjects?: ContentPlace[];
  /**
   * The app lock's hash of the student's PIN (client/pin-lock-hash.ts): the
   * phone checks the PIN itself, so the lock works offline.
   */
  pinLockHash: string;
  /** When they last signed in on this phone (ISO 8601, UTC). */
  signedInAt: string;
  /**
   * The newest time the server received one of their answers, among those
   * this phone has from the server (the server's clock, ISO 8601, UTC): each
   * sync reads the student's answers from a little before it. Missing until
   * a sync first brings their answers.
   */
  newestReceivedAt?: string;
  /**
   * The wrong PINs typed at the app lock (client/app-lock.ts), kept here so
   * closing Darsi doesn't start the count again. Missing when there are none:
   * a right PIN and a new sign-in both clear them.
   */
  pinLockout?: PinLockout;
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
  students: {
    key: string;
    value: StoredStudent;
  };
}

export type Store = IDBPDatabase<DarsiDB>;

const DATABASE_NAME = "darsi";
// Raise it, with a step in `upgrade`, whenever the stores change.
const VERSION = 2;

/**
 * The store can't be upgraded now: another tab, or the installed app, still
 * has an older version of Darsi open, which holds the store at its version.
 * The student must close it (pages made before version 2 don't let go).
 */
export class StoreBlockedError extends Error {
  constructor() {
    super("The store is open at an older version in another page");
    this.name = "StoreBlockedError";
  }
}

/**
 * Opens a new connection to the store, creating or upgrading it on first use.
 * Rejects with `StoreBlockedError` instead of waiting while another page
 * holds an older version; the upgrade still happens once that page closes.
 */
export function openStore(): Promise<Store> {
  return new Promise((resolve, reject) => {
    let blocked = false;
    openDB<DarsiDB>(DATABASE_NAME, VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const attempts = db.createObjectStore("attempts", { keyPath: "id" });
          attempts.createIndex("by-student-status", ["studentId", "status"]);
          db.createObjectStore("device");
        }
        if (oldVersion < 2) {
          db.createObjectStore("students", { keyPath: "id" });
        }
      },
      blocked() {
        blocked = true;
        reject(new StoreBlockedError());
      },
      // A newer version of Darsi, in another page, wants to upgrade the
      // store: let go of it. This page's code is now out of date, so its
      // reads fail until it's reloaded.
      blocking(_currentVersion, _blockedVersion, event) {
        (event.target as IDBDatabase).close();
      },
    }).then((store) => {
      // Opened after all, once the other page closed: nobody waits for it.
      if (blocked) store.close();
      else resolve(store);
    }, reject);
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
 * The student isn't on this phone (any more): the students check removed
 * them, so nothing more of theirs is saved.
 */
export class StudentNotStoredError extends Error {
  constructor() {
    super("The student isn't stored on this phone");
    this.name = "StudentNotStoredError";
  }
}

/**
 * Saves a new answer in its student's queue. Saving the same answer again
 * (a double tap, a retried save) changes nothing, and an answer the server
 * already has never goes back to waiting. Rejects with
 * `StudentNotStoredError`, saving nothing, when the student isn't stored on
 * this phone: an answer given just as the students check removed them would
 * otherwise wait forever, with no student to send it or remove it.
 */
export async function addAnswer(
  store: Store,
  attempt: AttemptRecord,
): Promise<void> {
  const tx = store.transaction(["attempts", "students"], "readwrite");
  const attempts = tx.objectStore("attempts");
  // In the answer's transaction, so a removal can't come between the two.
  if (
    (await tx.objectStore("students").getKey(attempt.studentId)) === undefined
  ) {
    tx.abort();
    await tx.done.catch(() => {});
    throw new StudentNotStoredError();
  }
  if ((await attempts.getKey(attempt.id)) === undefined) {
    await attempts.add({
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
  return rows.map((row) => row.attempt).sort(byAnsweredAt);
}

/**
 * All of a student's answers on this phone, waiting or synced, oldest first:
 * what their progress and their level in a skill are worked out from.
 */
export async function studentAnswers(
  store: Store,
  studentId: string,
): Promise<AttemptRecord[]> {
  const tx = store.transaction("attempts");
  const index = tx.store.index("by-student-status");
  const [waiting, synced] = await Promise.all([
    index.getAll([studentId, "waiting"]),
    index.getAll([studentId, "synced"]),
    tx.done,
  ]);
  return [...waiting, ...synced].map((row) => row.attempt).sort(byAnsweredAt);
}

function byAnsweredAt(a: AttemptRecord, b: AttemptRecord): number {
  return a.answeredAt < b.answeredAt ? -1 : a.answeredAt > b.answeredAt ? 1 : 0;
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

/** How many of a student's answers this phone knows the server has. */
export function countSynced(store: Store, studentId: string): Promise<number> {
  return store.countFromIndex("attempts", "by-student-status", [
    studentId,
    "synced",
  ]);
}

/** An answer the server sent back, with when it received it. */
export interface PulledRecord {
  attempt: AttemptRecord;
  receivedAt: string;
}

/**
 * Saves answers a sync brought back from the server, each once: an answer the
 * phone already has, waiting or not, is now known to be on the server, and
 * keeps the record this phone made of it. Only that student's answers are
 * saved, and their newest received time moves forward, never back. Nothing
 * is saved for a student the phone no longer has: one the students check
 * removed while the sync ran.
 */
export async function savePulled(
  store: Store,
  studentId: string,
  pulled: readonly PulledRecord[],
): Promise<void> {
  const own = pulled.filter(({ attempt }) => attempt.studentId === studentId);
  if (own.length === 0) return;
  const tx = store.transaction(["attempts", "students"], "readwrite");
  const students = tx.objectStore("students");
  const student = await students.get(studentId);
  if (student === undefined) {
    await tx.done;
    return;
  }
  const attempts = tx.objectStore("attempts");
  for (const { attempt, receivedAt } of own) {
    const row = await attempts.get(attempt.id);
    await attempts.put({
      id: attempt.id,
      studentId,
      status: "synced",
      attempt: row?.studentId === studentId ? row.attempt : attempt,
      receivedAt,
    });
  }
  const newest = own.reduce(
    (latest, { receivedAt }) => (receivedAt > latest ? receivedAt : latest),
    student.newestReceivedAt ?? "",
  );
  if (newest !== student.newestReceivedAt) {
    await students.put({ ...student, newestReceivedAt: newest });
  }
  await tx.done;
  notifyChange("answers");
}

/**
 * The newest time the server received one of a student's answers, among
 * those this phone has from the server.
 */
export async function newestReceivedAt(
  store: Store,
  studentId: string,
): Promise<string | undefined> {
  return (await store.get("students", studentId))?.newestReceivedAt;
}

/**
 * Removes students from this phone completely: their answers, waiting or
 * not, their record with the app lock's PIN hash, and their place as the
 * current student. Tells whether the current student was one of them.
 */
export async function removeStudents(
  store: Store,
  studentIds: readonly string[],
): Promise<{ removedCurrent: boolean }> {
  if (studentIds.length === 0) return { removedCurrent: false };
  const tx = store.transaction(["attempts", "students", "device"], "readwrite");
  const attempts = tx.objectStore("attempts");
  const index = attempts.index("by-student-status");
  for (const studentId of studentIds) {
    for (const status of ["waiting", "synced"] as const) {
      for (const id of await index.getAllKeys([studentId, status])) {
        await attempts.delete(id);
      }
    }
    await tx.objectStore("students").delete(studentId);
  }
  const device = tx.objectStore("device");
  const current = await device.get("currentStudentId");
  const removedCurrent = current !== undefined && studentIds.includes(current);
  if (removedCurrent) await device.delete("currentStudentId");
  await tx.done;
  notifyChange("answers");
  notifyChange("students");
  if (removedCurrent) notifyChange("student");
  return { removedCurrent };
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
 * Remembers a student who just signed in on this phone and makes them the
 * current student, in one step: the phone's list of students and the
 * current student can't disagree. How far the phone has read the student's
 * answers from the server stays, since their answers stay too. The wrong PINs
 * typed at the app lock don't: the server just checked the PIN.
 */
export async function rememberSignIn(
  store: Store,
  student: StoredStudent,
): Promise<void> {
  const tx = store.transaction(["students", "device"], "readwrite");
  const students = tx.objectStore("students");
  const before = await students.get(student.id);
  await Promise.all([
    students.put({
      ...student,
      newestReceivedAt: before?.newestReceivedAt ?? student.newestReceivedAt,
    }),
    tx.objectStore("device").put(student.id, "currentStudentId"),
    tx.done,
  ]);
  notifyChange("students");
  notifyChange("student");
}

/**
 * Replaces a stored student's subjects with the ones the server just sent,
 * so a subject the teacher adds reaches the phone without a new sign-in.
 * Nothing is written, and nobody told, when they're the same.
 */
export async function updateStudentSubjects(
  store: Store,
  studentId: string,
  subjects: ContentPlace[],
): Promise<void> {
  const tx = store.transaction("students", "readwrite");
  const student = await tx.store.get(studentId);
  const changed =
    student !== undefined &&
    JSON.stringify(student.subjects) !== JSON.stringify(subjects);
  if (changed) await tx.store.put({ ...student, subjects });
  await tx.done;
  if (changed) notifyChange("students");
}

/** A student who signed in on this phone, if it still has them. */
export function storedStudent(
  store: Store,
  studentId: string,
): Promise<StoredStudent | undefined> {
  return store.get("students", studentId);
}

/**
 * Changes the wrong PINs kept for a student, after a PIN was checked against
 * `checked`, their record as it was read. `decide` gets the wrong PINs as they
 * are now and says what to keep, in the same transaction, so two tabs checking
 * at the same moment both count. Returns what `decide` found, or `undefined`,
 * changing nothing, when the student has signed in again since: the PIN was
 * checked against a hash that's gone. Rejects with `StudentNotStoredError`
 * when the phone no longer has the student.
 */
export async function updatePinLockout<T>(
  store: Store,
  checked: StoredStudent,
  decide: (before: PinLockout | undefined) => {
    keep: PinLockout | undefined;
    found: T;
  },
): Promise<T | undefined> {
  const tx = store.transaction("students", "readwrite");
  const student = await tx.store.get(checked.id);
  // Each sign-in makes a new hash, with its own salt, even of the same PIN.
  const decided =
    student?.pinLockHash === checked.pinLockHash
      ? decide(student.pinLockout)
      : undefined;
  const changed =
    student !== undefined &&
    decided !== undefined &&
    decided.keep !== student.pinLockout;
  if (changed) await tx.store.put({ ...student, pinLockout: decided.keep });
  await tx.done;
  if (student === undefined) throw new StudentNotStoredError();
  if (changed) notifyChange("students");
  return decided?.found;
}

/** The students who signed in on this phone, the latest first. */
export async function storedStudents(store: Store): Promise<StoredStudent[]> {
  const students = await store.getAll("students");
  return students.sort((a, b) =>
    a.signedInAt > b.signedInAt ? -1 : a.signedInAt < b.signedInAt ? 1 : 0,
  );
}

/** The student signed in on this phone, with what the phone knows of them. */
export async function currentStudent(
  store: Store,
): Promise<StoredStudent | undefined> {
  const id = await currentStudentId(store);
  return id === undefined ? undefined : store.get("students", id);
}

/**
 * What changed: "answers" when answers are saved or synced, "student" when
 * another student signs in or the student signs out, "students" when the
 * phone's list of students changes.
 */
export type StoreChange = "answers" | "student" | "students";

const STORE_CHANGES: readonly unknown[] = [
  "answers",
  "student",
  "students",
] satisfies StoreChange[];

// The parts of the screen that show the store (the waiting count, the list
// of students) listen for changes, made on this page or in another tab of
// Darsi: switching student in one tab must not leave another tab showing the
// previous student's count.
const listeners = new Set<(change: StoreChange) => void>();

/** Other tabs hear of a change through a channel of this name. */
const CHANNEL_NAME = "darsi-store";

// Open only while this page has listeners, so a page that only writes keeps
// nothing open, and a test that stops listening leaves nothing running.
let channel: BroadcastChannel | undefined;

/**
 * Calls `listener` after every change to the store, made on this page or in
 * another tab; returns a way to stop.
 */
export function onStoreChange(
  listener: (change: StoreChange) => void,
): () => void {
  listeners.add(listener);
  if (channel === undefined && typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (STORE_CHANGES.includes(event.data)) {
        callListeners(event.data as StoreChange);
      }
    };
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      channel?.close();
      channel = undefined;
    }
  };
}

function callListeners(change: StoreChange): void {
  for (const listener of listeners) listener(change);
}

function notifyChange(change: StoreChange): void {
  callListeners(change);
  if (typeof BroadcastChannel === "undefined") return;
  // A channel never hears its own messages, so this page isn't told twice.
  // Without listeners here, a channel is opened just to send: a message
  // already sent still arrives after its channel is closed.
  if (channel) {
    channel.postMessage(change);
  } else {
    const sender = new BroadcastChannel(CHANNEL_NAME);
    sender.postMessage(change);
    sender.close();
  }
}
