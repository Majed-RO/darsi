"use client";

import { Delete, Minus } from "lucide-react";

import { toArabicIndicDigits } from "@/domain/digits";
import {
  deleteLast,
  toggleMinus,
  typeDigit,
  type TypedNumber,
  typedText,
} from "@/domain/typed-number";
import { ar } from "@/messages/ar";

// Digits in a dialer's grid, but right to left, as Arabic is read: ١ ٢ ٣ on
// the top row from the right, ٠ at the bottom between the minus key (right)
// and delete (left). The sign-in keypad stays left to right, since codes and
// PINs are Western digits read left to right.
const ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
];
const ZERO = "0";

type AnswerKeypadProps = {
  id: string;
  value: TypedNumber;
  onChange: (value: TypedNumber) => void;
  disabled?: boolean;
  /** The ID of a message about the answer, such as "try again". */
  describedBy?: string;
};

/**
 * A whole-number answer, typed on Darsi's keypad: Arabic-Indic digits, a
 * minus key that turns the sign on and off, and delete. The field shows the
 * number as every number is shown (ADR 011), right to left, so a negative
 * keeps its minus on the right ("٥-"). The phone's keyboard never opens.
 */
export function AnswerKeypad({
  id,
  value,
  onChange,
  disabled = false,
  describedBy,
}: AnswerKeypadProps) {
  const text = ar.practice.keypad;
  return (
    // Compact, so the question, the keypad and the check button fit on a
    // small phone's screen without scrolling.
    <div className="flex flex-col gap-2">
      {/* The field speaks for itself on screen; screen readers still read it. */}
      <label htmlFor={id} className="sr-only">
        {text.answer}
      </label>
      <output
        id={id}
        aria-describedby={describedBy}
        className="flex h-12 w-full items-center justify-center rounded-lg border border-input bg-background px-3 text-3xl tabular-nums"
      >
        {typedText(value) === "" ? (
          // Says what the field waits for, and so why the button under the
          // keypad is still gray. Screen readers have the label.
          <span aria-hidden="true" className="text-base text-muted-foreground">
            {text.empty}
          </span>
        ) : (
          <bdi dir="rtl">{typedText(value)}</bdi>
        )}
      </output>
      <div
        dir="rtl"
        role="group"
        aria-label={text.label}
        className="grid grid-cols-3 gap-2"
      >
        {ROWS.flat().map((digit) => (
          <KeypadButton
            key={digit}
            onClick={() => onChange(typeDigit(value, digit))}
            disabled={disabled}
          >
            {toArabicIndicDigits(digit)}
          </KeypadButton>
        ))}
        <KeypadButton
          onClick={() => onChange(toggleMinus(value))}
          disabled={disabled}
          label={text.minus}
          pressed={value.negative}
        >
          <Minus aria-hidden="true" className="size-6" />
        </KeypadButton>
        <KeypadButton
          onClick={() => onChange(typeDigit(value, ZERO))}
          disabled={disabled}
        >
          {toArabicIndicDigits(ZERO)}
        </KeypadButton>
        <KeypadButton
          onClick={() => onChange(deleteLast(value))}
          disabled={disabled}
          label={text.delete}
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
  pressed,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled: boolean;
  label?: string;
  /** For the minus key: whether the number is negative. */
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      className="flex h-12 items-center justify-center rounded-lg bg-secondary text-2xl font-medium text-secondary-foreground tabular-nums transition-colors outline-none select-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted disabled:opacity-50 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
    >
      {children}
    </button>
  );
}
