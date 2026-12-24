"use client";

import { type ReactNode, useId, useState } from "react";

import { ar } from "@/messages/ar";
import { arabicPluralForm } from "@/messages/plural";
import { Button } from "@/ui/button";
import { CodeInput } from "@/ui/code-input";
import { Loading } from "@/ui/loading";
import { NumberText } from "@/ui/number-text";

// A step that asks for digits on Darsi's keypad, and what it says about a
// PIN: shared by the sign-in page (ADR 005) and the app lock (ADR 021).

const text = ar.studentSignIn;

/** One step that asks for digits on Darsi's keypad: a code or a PIN. */
export function DigitsStep({
  heading,
  hint,
  label,
  hideLabel,
  length,
  groupSize,
  masked,
  pending,
  disabled = false,
  error,
  onComplete,
  back,
  backLabel = text.code.back,
}: {
  /** Left out when the screen has its own. */
  heading?: string;
  hint?: string;
  label: string;
  /** Keeps the label for screen readers only. */
  hideLabel?: boolean;
  length: number;
  groupSize?: number;
  masked?: boolean;
  /** The digits are being checked. */
  pending: boolean;
  /** No digits can be typed now, such as during a lockout. */
  disabled?: boolean;
  error?: ReactNode;
  /** Called once all the digits are typed. */
  onComplete: (digits: string) => void;
  back?: () => void;
  backLabel?: string;
}) {
  const id = useId();
  const [value, setValue] = useState("");
  return (
    <section className="flex flex-col gap-4">
      {heading && <h1 className="text-2xl font-bold">{heading}</h1>}
      {hint && <p className="text-muted-foreground">{hint}</p>}
      <CodeInput
        id={`${id}-digits`}
        label={label}
        hideLabel={hideLabel}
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
        disabled={pending || disabled}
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

/** A wrong PIN, with the tries left once there are few. */
export function WrongPinText({ triesLeft }: { triesLeft: number | undefined }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {text.pin.wrong}
      {triesLeft === 1 && <span>{text.pin.triesLeft.one}</span>}
      {triesLeft === 2 && <span>{text.pin.triesLeft.two}</span>}
    </span>
  );
}

/** Too many wrong PINs, with the minutes to wait. */
export function LockedOutText({ minutesLeft }: { minutesLeft: number }) {
  const form = arabicPluralForm(minutesLeft);
  // "دقيقة واحدة" and "دقيقتين" already say the number.
  const showNumber = form !== "zero" && form !== "one" && form !== "two";
  return (
    <span className="inline-flex flex-wrap gap-1">
      {text.pin.locked}
      {showNumber && <NumberText value={minutesLeft} />}
      {text.pin.minutes[form]}
    </span>
  );
}
