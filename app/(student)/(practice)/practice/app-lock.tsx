"use client";

import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";

import { checkLockPin } from "@/client/app-lock";
import { getStore, type StoredStudent } from "@/client/store";
import { useOnline } from "@/client/use-online";
import { lockedOutUntil } from "@/domain/app-lock";
import {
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
      {/* A new sign-in, in another tab, clears the wrong PINs. */}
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
  const [lockout, setLockout] = useState(student.pinLockout ?? NO_LOCKOUT);
  const [message, setMessage] = useState<
    { kind: "wrong"; triesLeft: number | undefined } | { kind: "failed" }
  >();
  // Changes with every PIN typed, so each try starts with an empty field.
  const [entry, setEntry] = useState(0);
  const [pending, startTransition] = useTransition();

  const [now, setNow] = useState(() => Date.now());
  const until = lockedOutUntil(lockout, new Date(now));
  const isLockedOut = until !== undefined;
  useEffect(() => {
    if (!isLockedOut) return;
    // Counts the minutes down, and gives the keypad back at the end.
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isLockedOut]);

  function check(pin: string) {
    startTransition(async () => {
      try {
        const result = await checkLockPin(await getStore(), student.id, pin);
        // The right PIN opens the screen, which takes this one's place.
        if (result.status === "right") return;
        setLockout(result.lockout);
        setMessage(
          result.status === "wrong"
            ? { kind: "wrong", triesLeft: result.triesLeft }
            : undefined,
        );
      } catch {
        setMessage({ kind: "failed" });
      }
      setNow(Date.now());
      setEntry((n) => n + 1);
    });
  }

  const said = isLockedOut ? (
    <LockedOutText minutesLeft={minutesUntil(until, new Date(now))} />
  ) : message?.kind === "wrong" ? (
    <WrongPinText triesLeft={message.triesLeft} />
  ) : message?.kind === "failed" ? (
    <>
      <span className="me-1">{text.failed.before}</span>
      <a href={SWITCH_STUDENT} className="font-medium underline">
        {text.failed.signIn}
      </a>
    </>
  ) : undefined;
  const mayHaveForgotten =
    isLockedOut || lockout.failedPinAttempts >= TRIES_LEFT_FROM;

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
