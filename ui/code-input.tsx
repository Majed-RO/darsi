"use client";

import { cn } from "cn";
import { Delete } from "lucide-react";

import { toWesternDigits } from "@/domain/digits";
import { ar } from "@/messages/ar";

// Digits as on a phone's dialer: 1 2 3 on the top row, 0 at the bottom.
const ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
];
const ZERO = "0";

type CodeInputProps = {
  id: string;
  label: string;
  /** Keeps the label for screen readers only, where a hint above says it. */
  hideLabel?: boolean;
  /** How many digits: 8 for a sign-in code, 4 for a PIN. */
  length: number;
  /** Where a space goes as it's shown: 4 shows "4829 1735". */
  groupSize?: number;
  /** Dots instead of digits, for a PIN. */
  masked?: boolean;
  /** The digits so far, in Western digits. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** The ID of a message about the field, such as an error. */
  describedBy?: string;
  invalid?: boolean;
};

/**
 * A sign-in code or a PIN, typed on Darsi's keypad (ADR 017): Western digits,
 * left to right, so a child never needs the phone's keyboard or a change of
 * keyboard language. The field is a real input that keeps the phone's
 * keyboard closed (`inputMode="none"`), so a code can still be pasted, in any
 * digit script, and typed on a computer's keyboard.
 */
export function CodeInput({
  id,
  label,
  hideLabel = false,
  length,
  groupSize,
  masked = false,
  value,
  onChange,
  disabled = false,
  describedBy,
  invalid = false,
}: CodeInputProps) {
  const set = (typed: string) =>
    onChange(
      toWesternDigits(typed)
        .replace(/[^0-9]/g, "")
        .slice(0, length),
    );

  return (
    <div className="flex flex-col gap-4">
      <label
        htmlFor={id}
        className={hideLabel ? "sr-only" : "text-sm font-medium"}
      >
        {label}
      </label>
      <input
        id={id}
        dir="ltr"
        inputMode="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={groupSize ? group(value, groupSize) : value}
        onChange={(event) => set(event.target.value)}
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className={cn(
          "h-14 w-full rounded-lg border border-input bg-background px-3 text-center text-3xl tracking-widest tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive",
          masked && "[-webkit-text-security:disc]",
        )}
      />
      <div
        dir="ltr"
        role="group"
        aria-label={ar.studentSignIn.keypad.label}
        className="grid grid-cols-3 gap-3"
      >
        {ROWS.flat().map((digit) => (
          <KeypadButton
            key={digit}
            onClick={() => set(value + digit)}
            disabled={disabled}
          >
            {digit}
          </KeypadButton>
        ))}
        <span aria-hidden="true" />
        <KeypadButton onClick={() => set(value + ZERO)} disabled={disabled}>
          {ZERO}
        </KeypadButton>
        <KeypadButton
          onClick={() => onChange(value.slice(0, -1))}
          disabled={disabled}
          label={ar.studentSignIn.keypad.delete}
        >
          <Delete aria-hidden="true" className="size-6" />
        </KeypadButton>
      </div>
    </div>
  );
}

function KeypadButton({
  children,
  onClick,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex h-14 items-center justify-center rounded-lg bg-secondary text-2xl font-medium text-secondary-foreground tabular-nums transition-colors outline-none select-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted disabled:opacity-50"
    >
      {children}
    </button>
  );
}

/** "48291735" as "4829 1735": a space after every `size` digits. */
function group(digits: string, size: number): string {
  return digits.replace(new RegExp(`(\\d{${size}})(?=\\d)`, "g"), "$1 ");
}
