import { expect, type Page } from "@playwright/test";

import { toWesternDigits } from "@/domain/digits";
import { ar } from "@/messages/ar";

import { addMath7, firstSignIn, newStudents } from "./students";

/** The sample's first unit, and its multiplication skill. */
export const SKILL = "/practice#palestine/math/grade-7/order-of-operations";
export const MULTIPLY = `${SKILL}/multiply`;

/**
 * Signs a new student in, with the class's math added, and waits until the
 * practice app has opened: a jump to another address before then would be
 * undone by the sign-in's own page load still arriving.
 */
export async function signedInStudent(page: Page, name: string): Promise<void> {
  const [slip] = await newStudents(page, name);
  await addMath7(page);
  await firstSignIn(page, slip!, name);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.practice.subjects.title,
  );
}

/** The question's numbers, in reading order, as Western numbers. */
export async function questionNumbers(page: Page): Promise<number[]> {
  const question = page.getByRole("heading", { level: 2 });
  const shown = toWesternDigits((await question.textContent()) ?? "");
  return [...shown.matchAll(/-?[0-9]+/g)].map((match) => Number(match[0]));
}

/** Types a number on the answer keypad, minus key and all, and checks it. */
export async function answerNumber(page: Page, value: number): Promise<void> {
  const keypad = page.getByRole("group", { name: ar.practice.keypad.label });
  for (const digit of String(Math.abs(value))) {
    const shown = toArabicIndic(digit);
    await keypad.getByRole("button", { name: shown, exact: true }).click();
  }
  if (value < 0) {
    await keypad
      .getByRole("button", { name: ar.practice.keypad.minus })
      .click();
  }
  await page.getByRole("button", { name: ar.practice.round.check }).click();
}

export function toArabicIndic(digit: string): string {
  return String.fromCharCode(0x0660 + Number(digit));
}

/** Answers the multiplication on screen, right or wrong, and checks it. */
export async function multiply(page: Page, right: boolean): Promise<void> {
  const [a, b] = await questionNumbers(page);
  const product = a! * b!;
  // Never a known misconception's answer (a + b): an unknown wrong one.
  await answerNumber(page, right ? product : product + 100);
}
