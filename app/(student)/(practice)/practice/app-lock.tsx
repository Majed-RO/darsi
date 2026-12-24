"use client";

import {
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";

import { checkLockPin } from "@/client/app-lock";
import { getStore, type StoredStudent } from "@/client/store";
import { useNowEachSecond } from "@/client/use-now";
import { useOnline } from "@/client/use-online";
import { lockedOutUntil } from "@/domain/app-lock";
import {
  MAX_WRONG_PINS,
  minutesUntil,
  NO_LOCKOUT,
  PIN_LENGTH,
  TRIES_LEFT_FROM,
} from "@/domain/pin";
import { ar } from "@/messages/ar";

import { DigitsStep, LockedOutText, WrongPinText } from "../../digits-step";
import { SWITCH_STUDENT } from "../current-student";
import { ScreenTitle } from "./screen-parts";

const text = ar.practice.lock;

/**
 * Asks for the student's PIN before showing their screen, and again after a
 * while without use (ADR 021). Give it the screen's key.
 *
 * Until the PIN is typed, the screen isn't there at all. When Darsi locks
 * again later, the screen stays, hidden, and the PIN brings it back as it
 * was: a round starts again when its screen is made anew, so taking it away
 * would lose the question the student was on.
 */
export function AppLock({
  student,
  unlocked,
  children,
}: {
  student: StoredStudent;
  /** From `useUnlocked`, which the practice app keeps through every screen. */
  unlocked: boolean;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState(unlocked);
  if (unlocked && !opened) setOpened(true);

  const screen = useRef<HTMLDivElement>(null);
  // How far down the screen was, once it has been shown.
  const scrolledTo = useRef<number>(undefined);
  useLayoutEffect(() => {
    if (!unlocked) return;
    if (scrolledTo.current !== undefined) {
      // Back from the lock: the same place, with the focus on the title.
      window.scrollTo(0, scrolledTo.current);
      screen.current?.querySelector("h1")?.focus({ preventScroll: true });
    }
    const remember = () => {
      scrolledTo.current = window.scrollY;
    };
    remember();
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, [unlocked]);

  return (
    <>
      {/* A new sign-in, in another tab, starts the lock again. */}
      {!unlocked && <LockScreen key={student.signedInAt} student={student} />}
      {(unlocked || opened) && (
        // "contents": the screen's parts are laid out by the page itself.
        <div ref={screen} className={unlocked ? "contents" : "hidden"}>
          {children}
        </div>
      )}
    </>
  );
}

function LockScreen({ student }: { student: StoredStudent }) {
  const online = useOnline();
  const greeting = `${ar.studentSignIn.pin.greeting} ${student.displayName}`;
  // What the last PIN typed here was.
  const [last, setLast] = useState<"wrong" | "failed">();
  // Changes with every PIN typed, so each try starts with an empty field.
  const [entry, setEntry] = useState(0);
  const [pending, startTransition] = useTransition();

  // Always from the student's record, which every tab's tries change: a
  // lockout shows here at once, wherever the 5th wrong PIN was typed. The
  // clock counts the minutes down, and gives the keypad back at the end.
  const lockout = student.pinLockout ?? NO_LOCKOUT;
  const wrongPins = lockout.failedPinAttempts;
  const now = new Date(useNowEachSecond());
  const until = lockedOutUntil(lockout, now);
  const isLockedOut = until !== undefined;

  function check(pin: string) {
    startTransition(async () => {
      try {
        const found = await checkLockPin(await getStore(), student.id, pin);
        // The right PIN opens the screen, which takes this one's place.
        if (found === "right") return;
        setLast(found === "wrong" ? "wrong" : undefined);
      } catch {
        setLast("failed");
      }
      setEntry((n) => n + 1);
    });
  }

  const said = isLockedOut ? (
    <LockedOutText minutesLeft={minutesUntil(until, now)} />
  ) : last === "wrong" && wrongPins > 0 ? (
    <WrongPinText
      triesLeft={
        wrongPins >= TRIES_LEFT_FROM ? MAX_WRONG_PINS - wrongPins : undefined
      }
    />
  ) : last === "failed" ? (
    <>
      <span className="me-1">{text.failed.before}</span>
      <a href={SWITCH_STUDENT} className="font-medium underline">
        {text.failed.signIn}
      </a>
    </>
  ) : undefined;
  const mayHaveForgotten = isLockedOut || wrongPins >= TRIES_LEFT_FROM;

  return (
    <div className="flex flex-col gap-4">
      <ScreenTitle>{greeting}</ScreenTitle>
      <DigitsStep
        key={entry}
        hint={text.hint}
        label={ar.studentSignIn.pin.label}
        hideLabel
        length={PIN_LENGTH}
        masked
        pending={pending}
        disabled={isLockedOut}
        error={
          (said || mayHaveForgotten) && (
            <>
              {said}
              {mayHaveForgotten && (
                <span className="block">{text.forgotten}</span>
              )}
            </>
          )
        }
        onComplete={check}
      />
      {online ? (
        <a
          href={SWITCH_STUDENT}
          className="self-center text-sm font-medium underline"
        >
          {text.switchStudent}
        </a>
      ) : (
        // The sign-in page wouldn't open.
        <p className="self-center text-sm text-muted-foreground">
          {text.switchOffline}
        </p>
      )}
    </div>
  );
}
