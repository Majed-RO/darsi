import type { Page } from "@playwright/test";

import { toWesternDigits } from "@/domain/digits";
import { ar } from "@/messages/ar";

import { addMath7, firstSignIn, newStudents } from "./students";

/** The sample's first unit, and its multiplication skill. */
export const SKILL = "/practice#palestine/math/grade-7/order-of-operations";
export const MULTIPLY = `${SKILL}/multiply`;

/** Signs a new student in, with the class's math added. */
export async function signedInStudent(page: Page, name: string): Promise<void> {
  const [slip] = await newStudents(page, name);
  await addMath7(page);
  await firstSignIn(page, slip!, name);
}

/** The question's numbers, in reading order, as Western numbers. */
export async function questionNumbers(page: Page): Promise<number[]> {
  const question = page.getByRole("heading", { level: 2 });
  const shown = toWesternDigits((await question.textContent()) ?? "");
  return [...shown.matchAll(/-?[0-9]+/g)].map((match) => Number(match[0]));
}

/**
 * Types a number on the answer keypad, minus key and all, and sends it with
 * the button named `send`.
 */
export async function answerNumber(
  page: Page,
  value: number,
  send: string = ar.practice.round.check,
): Promise<void> {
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
  await page.getByRole("button", { name: send, exact: true }).click();
}

/**
 * The right answer to the question on screen, in any skill of the sample's
 * first unit, worked out from its text.
 */
export async function rightAnswer(page: Page): Promise<number> {
  const question = page.getByRole("heading", { level: 2 });
  const hasBrackets = (await question.textContent())!.includes("(");
  const [a, b, c, d] = await questionNumbers(page);
  if (c === undefined) return a! * b!;
  if (hasBrackets) return (a! + b!) * c;
  return d === undefined ? a! + b! * c : a! - b! * c + d;
}

/** The attempts saved on the phone, oldest first. */
export async function savedAttempts(
  page: Page,
): Promise<Record<string, unknown>[]> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("darsi");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<{ attempt: Record<string, unknown> }[]>(
      (resolve, reject) => {
        const request = db
          .transaction("attempts")
          .objectStore("attempts")
          .getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    db.close();
    return rows
      .map((row) => row.attempt)
      .sort((a, b) => String(a.answeredAt).localeCompare(String(b.answeredAt)));
  });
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
