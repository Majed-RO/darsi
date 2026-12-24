"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";

import {
  isConnectionLost,
  noteConnectionLost,
  whenReachable,
} from "@/client/connection";
import { latestRead } from "@/client/latest-read";
import { oneTabAtATime, SIGN_IN_LOCK } from "@/client/one-tab-at-a-time";
import { hashPinForLock } from "@/client/pin-lock-hash";
import { endedInHash } from "@/client/session-ended";
import {
  countWaiting,
  currentStudent,
  currentStudentId,
  getStore,
  onStoreChange,
  rememberSignIn,
  setCurrentStudent,
  StoreBlockedError,
  storedStudents,
  type StoredStudent,
} from "@/client/store";
import { keepStudentsChecked } from "@/client/students-check";
import { checkNewPin, type NewPinError, PIN_LENGTH } from "@/domain/pin";
import { parseSignInCode, SIGN_IN_CODE_LENGTH } from "@/domain/sign-in-code";
import { studentNameKey } from "@/domain/student-name";
import { ar } from "@/messages/ar";
import { arabicPluralForm } from "@/messages/plural";
import { PRACTICE_HOME } from "@/server/auth/routes";
import type { SignedInStudent } from "@/server/auth/student-session";
import { Button } from "@/ui/button";
import { CodeInput } from "@/ui/code-input";
import { Loading } from "@/ui/loading";
import { NumberText } from "@/ui/number-text";
import { WaitingAnswers } from "@/ui/sync-status";

import {
  type ChoosePinAnswer,
  choosePinAction,
  endSessionAction,
  lookUpCodeAction,
  type SignInAnswer,
  signInAction,
} from "./actions";

// Student sign-in, one step at a time (ADR 005):
//
//   the slip's link (/sign-in#48291735) ─┐
//   the code, typed or pasted ───────────┼─► PIN ─► (first time) choose a PIN ─► practice
//   a name from the phone's list ────────┘
//
// While the page is open, the phone's students are checked with the server
// (client/students-check.ts), and the list follows every change: a student
// a teacher deleted leaves it, and with nobody left, the code screen opens.
//
// The page opens on:
// - the PIN screen, when the address carries a code after "#";
// - the practice app, when a student is already signed in on this phone;
// - otherwise the phone's list of students, or the code screen if there's
//   nobody on it. "Switch student" in the practice app opens the page with
//   `?switch`, which first signs the current student out. So does the sync
//   when it finds a session ended, naming whose (client/session-ended.ts):
//   if another student has signed in since, the page leaves them signed in
//   and opens the practice app.
//
// It leaves for the practice app with a full page load, not the router's
// navigation: Next.js would keep this page hidden in memory, with the PINs
// just typed, and bring it back as it was on the next visit.
//
// What signs a student in or out, on the server and on the phone, runs in
// one tab at a time, so the phone's current student is always the server's.
// The side menu's links wait for it as well (side-menu.tsx).

const text = ar.studentSignIn;

/** Opens the practice app as a new page (see above). */
function openPractice() {
  window.location.replace(PRACTICE_HOME);
}

/** Which message a failure gets: an older Darsi holding the store, or any other. */
function failure(error: unknown): "blocked" | "failed" {
  return error instanceof StoreBlockedError ? "blocked" : "failed";
}

/** The code in the slip's link ("#48291735"), if the address has one. */
function codeInHash(hash: string): string | undefined {
  try {
    return parseSignInCode(decodeURIComponent(hash.slice(1)));
  } catch {
    // A broken address ("#%"): there's no code in it.
    return undefined;
  }
}

/** A student on the phone's list, as shown. */
type ListedStudent = StoredStudent & {
  waiting: number | undefined;
  /** Two students on the list share this name, so the class is shown. */
  showClass: boolean;
};

type PinMessage =
  | { kind: "wrong"; triesLeft: number | undefined }
  | { kind: "locked"; minutesLeft: number }
  | { kind: "failed" | "blocked" };

type Step =
  | { kind: "starting" }
  | { kind: "students" }
  | { kind: "code"; error?: "unknown" | "failed" | "blocked" }
  | { kind: "pin"; code: string; displayName: string; message?: PinMessage }
  | {
      kind: "choose";
      code: string;
      displayName: string;
      temporaryPin: string;
      /** The new PIN, once typed the first time. */
      first?: string;
      error?: NewPinError | "mismatch" | "failed";
    }
  | { kind: "already-replaced"; code: string; displayName: string };

type Student = { code: string; displayName: string };

export function SignInFlow() {
  const [step, setStep] = useState<Step>({ kind: "starting" });
  // Changes with every step shown, so each one starts with an empty field.
  const [entry, setEntry] = useState(0);
  const [students, setStudents] = useState<ListedStudent[]>([]);
  const [pending, startTransition] = useTransition();
  const started = useRef(false);
  // Reads the phone's list again (see the effect below).
  const refreshList = useRef(() => {});

  function show(next: Step) {
    setStep(next);
    setEntry((n) => n + 1);
  }

  /**
   * Runs a step's work; a failure to reach the server shows `failed`. Every
   * request to the server goes through whenReachable, right before it's sent:
   * it's sent only when the phone is online and the server answers a short
   * check, since a phone may otherwise leave it waiting for a minute or more.
   */
  function run(work: () => Promise<void>, failed: () => void) {
    startTransition(async () => {
      try {
        await work();
      } catch (error) {
        if (isConnectionLost(error)) noteConnectionLost();
        failed();
      }
    });
  }

  /**
   * Checks a PIN on the server, then shows the answer (one tab at a time).
   * The server is checked once this tab holds the lock, since another tab's
   * sign-in can keep it waiting.
   */
  function checkPin(
    ask: () => Promise<SignInAnswer | ChoosePinAnswer>,
    student: Student,
    pin: string,
    temporaryPin: string,
    failed: () => void,
  ) {
    run(
      () =>
        oneTabAtATime(SIGN_IN_LOCK, async () =>
          answered(await whenReachable(ask), student, pin, temporaryPin),
        ),
      failed,
    );
  }

  async function lookUp(code: string): Promise<Step> {
    const found = await whenReachable(() => lookUpCodeAction(code));
    return found.status === "found"
      ? { kind: "pin", code, displayName: found.displayName }
      : { kind: "code", error: "unknown" };
  }

  /** The phone's list, or the code screen when nobody is on it. */
  async function list(): Promise<Step> {
    const listed = await listStudents();
    setStudents(listed);
    // Read once more, so a student the check removed during this read
    // leaves the list.
    refreshList.current();
    return listed.length > 0 ? { kind: "students" } : { kind: "code" };
  }

  useEffect(() => {
    const reader = latestRead(listStudents, (listed) => {
      // A failed read keeps the list shown: picking a student who's gone
      // only gets "unknown code" from the server.
      if (listed === undefined) return;
      setStudents(listed);
      if (listed.length === 0) {
        setStep((current) =>
          current.kind === "students" ? { kind: "code" } : current,
        );
      }
    });
    refreshList.current = reader.refresh;
    const unsubscribe = onStoreChange((change) => {
      if (change !== "student") reader.refresh();
    });
    const stopChecking = keepStudentsChecked();
    return () => {
      stopChecking();
      unsubscribe();
      reader.stop();
      refreshList.current = () => {};
    };
  }, []);

  useEffect(() => {
    // Once, even when React runs effects twice in development.
    if (started.current) return;
    started.current = true;

    const url = new URL(window.location.href);
    const code = codeInHash(url.hash);
    const switching = url.searchParams.has("switch");
    // Set when the practice app's sync found a session ended: whose it was.
    const ended = switching ? endedInHash(url.hash) : undefined;
    if (url.hash || switching) {
      // The code stays out of the browser's history.
      window.history.replaceState(null, "", url.pathname);
    }

    async function begin(): Promise<Step | undefined> {
      if (code !== undefined) return lookUp(code);
      const store = await getStore();
      const signedOut = await oneTabAtATime(SIGN_IN_LOCK, async () => {
        if (!switching && (await currentStudent(store)) !== undefined) {
          return false;
        }
        // A switch for a session that ended is only that student's: one who
        // signed in since, in another tab, stays signed in.
        if (ended !== undefined) {
          const current = await currentStudentId(store);
          if (current !== undefined && current !== ended) return false;
        }
        // Nobody is signed in on this phone now, so nobody is on the server.
        // The server first: if it can't be reached, the phone keeps its
        // student, and the practice app still shows who is signed in.
        await whenReachable(endSessionAction);
        // Also forgets a current student the phone has no record of (one
        // set before the phone kept records), which the practice app shows
        // as nobody.
        if ((await currentStudentId(store)) !== undefined) {
          await setCurrentStudent(store, undefined);
        }
        return true;
      });
      if (!signedOut) {
        openPractice();
        return undefined;
      }
      return list();
    }

    begin().then(
      (next) => next && show(next),
      (error: unknown) => {
        if (isConnectionLost(error)) noteConnectionLost();
        const reason = failure(error);
        show({
          kind: "code",
          // Without a code or a switch, a lost connection here costs nothing
          // yet: the code screen still works.
          error: reason === "blocked" || code || switching ? reason : undefined,
        });
      },
    );
    // Runs once: the page reads its address only when it opens.
  }, []);

  /**
   * Saves the student on the phone, then opens the practice app. If the phone
   * can't save them, the PIN screen asks again: the PIN just typed is now
   * the student's PIN, even when it replaced the temporary one.
   */
  async function finish(
    signedIn: SignedInStudent,
    pin: string,
    student: Student,
  ) {
    try {
      await rememberSignIn(await getStore(), {
        id: signedIn.studentId,
        signInCode: signedIn.signInCode,
        displayName: signedIn.displayName,
        className: signedIn.className,
        subjects: signedIn.subjects,
        pinLockHash: await hashPinForLock(pin),
        signedInAt: new Date().toISOString(),
      });
    } catch (error) {
      return show({
        kind: "pin",
        ...student,
        message: { kind: failure(error) },
      });
    }
    // The placeholder, not the keypad, until the practice app has opened.
    show({ kind: "starting" });
    openPractice();
  }

  /** What to show after the server checked a PIN. */
  async function answered(
    answer: SignInAnswer | ChoosePinAnswer,
    student: Student,
    pin: string,
    temporaryPin: string,
  ) {
    switch (answer.status) {
      case "signed-in":
        return finish(answer.student, pin, student);
      case "choose-pin":
        return show({ kind: "choose", ...student, temporaryPin });
      case "new-pin-refused":
        return show({
          kind: "choose",
          ...student,
          temporaryPin,
          error: answer.error,
        });
      case "wrong-pin":
      case "not-a-pin":
        return show({
          kind: "pin",
          ...student,
          message: {
            kind: "wrong",
            triesLeft:
              answer.status === "wrong-pin" ? answer.triesLeft : undefined,
          },
        });
      case "locked":
        return show({
          kind: "pin",
          ...student,
          message: { kind: "locked", minutesLeft: answer.minutesLeft },
        });
      case "already-replaced":
        return show({ kind: "already-replaced", ...student });
      case "unknown-code":
        return show({ kind: "code", error: "unknown" });
    }
  }

  function backToStart() {
    show(students.length > 0 ? { kind: "students" } : { kind: "code" });
  }

  switch (step.kind) {
    case "starting":
      return <Loading />;

    case "students":
      return (
        <StudentList
          students={students}
          onPick={(student) =>
            show({
              kind: "pin",
              code: student.signInCode,
              displayName: student.displayName,
            })
          }
          onNewCode={() => show({ kind: "code" })}
        />
      );

    case "code":
      return (
        <DigitsStep
          key={entry}
          heading={text.code.heading}
          hint={text.code.hint}
          label={text.code.label}
          length={SIGN_IN_CODE_LENGTH}
          groupSize={4}
          pending={pending}
          error={
            step.error === "unknown"
              ? text.code.unknown
              : step.error === "failed"
                ? text.failed
                : step.error === "blocked"
                  ? text.blocked
                  : undefined
          }
          onComplete={(typed) => {
            const code = parseSignInCode(typed);
            if (code === undefined)
              return show({ kind: "code", error: "unknown" });
            run(
              async () => show(await lookUp(code)),
              () => show({ kind: "code", error: "failed" }),
            );
          }}
          back={students.length > 0 ? backToStart : undefined}
        />
      );

    case "pin": {
      const student = { code: step.code, displayName: step.displayName };
      return (
        <DigitsStep
          key={entry}
          heading={`${text.pin.greeting} ${step.displayName}`}
          hint={text.pin.hint}
          label={text.pin.label}
          length={PIN_LENGTH}
          masked
          pending={pending}
          error={step.message && <PinMessageText message={step.message} />}
          onComplete={(pin) =>
            checkPin(
              () => signInAction(step.code, pin),
              student,
              pin,
              pin,
              () => show({ ...step, message: { kind: "failed" } }),
            )
          }
          back={backToStart}
          backLabel={text.pin.notYou}
        />
      );
    }

    case "choose": {
      const student = { code: step.code, displayName: step.displayName };
      const confirming = step.first !== undefined;
      return (
        <DigitsStep
          key={entry}
          heading={
            confirming ? text.choose.confirmHeading : text.choose.heading
          }
          hint={confirming ? undefined : text.choose.hint}
          label={confirming ? text.choose.confirmLabel : text.choose.label}
          length={PIN_LENGTH}
          masked
          pending={pending}
          error={
            step.error === "failed"
              ? text.failed
              : step.error && text.choose.errors[step.error]
          }
          onComplete={(pin) => {
            if (!confirming) {
              const chosen = checkNewPin(pin, step.temporaryPin);
              return show(
                chosen.ok
                  ? { ...step, first: chosen.pin, error: undefined }
                  : { ...step, error: chosen.error },
              );
            }
            if (pin !== step.first) {
              return show({ ...step, first: undefined, error: "mismatch" });
            }
            checkPin(
              () => choosePinAction(step.code, step.temporaryPin, pin),
              student,
              pin,
              step.temporaryPin,
              // Typed twice again, the same choice works whether or not the
              // server stored it before the answer was lost.
              () => show({ ...step, first: undefined, error: "failed" }),
            );
          }}
          back={backToStart}
          backLabel={text.pin.notYou}
        />
      );
    }

    case "already-replaced":
      return (
        <section className="flex flex-col gap-4">
          <h1 className="text-2xl font-bold">{text.alreadyReplaced.heading}</h1>
          <p role="alert">{text.alreadyReplaced.body}</p>
          <Button
            size="lg"
            className="h-12 text-base"
            onClick={() =>
              show({
                kind: "pin",
                code: step.code,
                displayName: step.displayName,
              })
            }
          >
            {text.alreadyReplaced.back}
          </Button>
        </section>
      );
  }
}

/** The students who signed in on this phone, with their waiting answers. */
async function listStudents(): Promise<ListedStudent[]> {
  const store = await getStore();
  const students = await storedStudents(store);
  const names = students.map((student) => studentNameKey(student.displayName));
  return Promise.all(
    students.map(async (student, i) => ({
      ...student,
      waiting: await countWaiting(store, student.id).catch(() => undefined),
      showClass: names.filter((name) => name === names[i]).length > 1,
    })),
  );
}

function StudentList({
  students,
  onPick,
  onNewCode,
}: {
  students: ListedStudent[];
  onPick: (student: ListedStudent) => void;
  onNewCode: () => void;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{text.students.heading}</h1>
      <p className="text-muted-foreground">{text.students.hint}</p>
      <ul className="flex flex-col gap-3">
        {students.map((student) => (
          <li key={student.id}>
            <button
              type="button"
              onClick={() => onPick(student)}
              className="flex w-full flex-col items-start gap-1 rounded-lg border border-border bg-background p-4 text-start outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="text-lg font-medium">
                {student.displayName}
                {student.showClass && (
                  <span className="text-muted-foreground">
                    {ar.common.separator}
                    {student.className}
                  </span>
                )}
              </span>
              {student.waiting !== undefined && student.waiting > 0 && (
                <span className="text-sm text-muted-foreground">
                  <WaitingAnswers count={student.waiting} />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        size="lg"
        className="h-12 text-base"
        onClick={onNewCode}
      >
        {text.students.newCode}
      </Button>
    </section>
  );
}

/** One step that asks for digits on Darsi's keypad: a code or a PIN. */
function DigitsStep({
  heading,
  hint,
  label,
  length,
  groupSize,
  masked,
  pending,
  error,
  onComplete,
  back,
  backLabel = text.code.back,
}: {
  heading: string;
  hint?: string;
  label: string;
  length: number;
  groupSize?: number;
  masked?: boolean;
  pending: boolean;
  error?: React.ReactNode;
  /** Called once all the digits are typed. */
  onComplete: (digits: string) => void;
  back?: () => void;
  backLabel?: string;
}) {
  const id = useId();
  const [value, setValue] = useState("");
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{heading}</h1>
      {hint && <p className="text-muted-foreground">{hint}</p>}
      <CodeInput
        id={`${id}-digits`}
        label={label}
        length={length}
        groupSize={groupSize}
        masked={masked}
        value={value}
        onChange={(digits) => {
          setValue(digits);
          if (digits.length === length && digits !== value) {
            onComplete(digits);
          }
        }}
        disabled={pending}
        describedBy={error ? `${id}-error` : undefined}
        invalid={Boolean(error)}
      />
      {/* One line for the step's message, or, while the digits are being
          checked, the spinner: the last message no longer answers them. */}
      <div className="min-h-6 text-sm">
        {pending && <Loading label={ar.common.checking} />}
        <p id={`${id}-error`} role="alert" className="text-destructive">
          {!pending && error}
        </p>
      </div>
      {back && (
        <Button variant="ghost" onClick={back} disabled={pending}>
          {backLabel}
        </Button>
      )}
    </section>
  );
}

function PinMessageText({ message }: { message: PinMessage }) {
  switch (message.kind) {
    case "failed":
      return text.failed;
    case "blocked":
      return text.blocked;
    case "wrong":
      return (
        <span className="inline-flex flex-wrap gap-1">
          {text.pin.wrong}
          {message.triesLeft === 1 && <span>{text.pin.triesLeft.one}</span>}
          {message.triesLeft === 2 && <span>{text.pin.triesLeft.two}</span>}
        </span>
      );
    case "locked": {
      const form = arabicPluralForm(message.minutesLeft);
      // "دقيقة واحدة" and "دقيقتين" already say the number.
      const showNumber = form !== "zero" && form !== "one" && form !== "two";
      return (
        <span className="inline-flex flex-wrap gap-1">
          {text.pin.locked}
          {showNumber && <NumberText value={message.minutesLeft} />}
          {text.pin.minutes[form]}
        </span>
      );
    }
  }
}
