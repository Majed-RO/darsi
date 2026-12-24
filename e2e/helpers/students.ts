import { expect, type Page } from "@playwright/test";

import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";

import { createClass, signIn } from "./classes";
import { TEST_USERS } from "./teachers";

const text = ar.teacher.students;
const slipText = ar.teacher.slip;

export type ShownSlip = {
  /** As shown: "4829 1735". */
  code: string;
  pin: string;
};

/** The slip on screen: checks what it shows and reads its code and PIN. */
export async function readSlip(page: Page, name: string): Promise<ShownSlip> {
  const slip = page.getByRole("region", { name: slipText.title });
  await expect(slip).toBeVisible();
  await expect(slip.getByText(name, { exact: true })).toBeVisible();

  const code = await slip
    .getByRole("definition")
    .filter({ has: page.getByText(/^\d{4} \d{4}$/) })
    .innerText();
  const pin = await slip
    .getByRole("definition")
    .filter({ has: page.getByText(/^\d{4}$/) })
    .innerText();

  // The code again, as a QR code and as a link with the code after "#".
  await expect(slip.getByRole("img", { name: slipText.qrLabel })).toBeVisible();
  const link = new URL(
    `/sign-in#${code.replace(" ", "")}`,
    page.url(),
  ).toString();
  await expect(slip.getByText(link, { exact: true })).toBeVisible();
  return { code, pin };
}

/** Adds a student from the class page's form. */
export async function addStudent(page: Page, name: string): Promise<void> {
  await page.getByLabel(text.nameLabel).fill(name);
  await page.getByRole("button", { name: text.add }).click();
}

/**
 * The test teacher makes a new class with these students, and hands over
 * their slips; the page stays on the class page.
 */
export async function newStudents(
  page: Page,
  ...names: string[]
): Promise<ShownSlip[]> {
  await signIn(page, TEST_USERS.teacher.email);
  await createClass(page);
  const slips: ShownSlip[] = [];
  for (const name of names) {
    await addStudent(page, name);
    slips.push(await readSlip(page, name));
    await page.getByRole("button", { name: slipText.done }).click();
  }
  return slips;
}

const signInText = ar.studentSignIn;

/** The PIN the student chooses: never the slip's temporary one. */
export function ownPin(slip: ShownSlip): string {
  return slip.pin === "2580" ? "1357" : "2580";
}

/** The slip's code without its space, as in the slip's link. */
export function digitsOf(slip: ShownSlip): string {
  return slip.code.replace(" ", "");
}

/** Types digits on Darsi's keypad. */
export async function tap(page: Page, digits: string): Promise<void> {
  const keypad = page.getByRole("group", { name: signInText.keypad.label });
  for (const digit of digits) {
    await keypad.getByRole("button", { name: digit, exact: true }).click();
  }
}

/** The PIN screen's greeting of the student. */
export function greeting(page: Page, name: string) {
  return page.getByRole("heading", {
    name: `${signInText.pin.greeting} ${name}`,
  });
}

/** Opens the app lock with the student's PIN, once it asks for it. */
export async function unlock(
  page: Page,
  name: string,
  pin: string,
): Promise<void> {
  await expect(greeting(page, name)).toBeVisible();
  await tap(page, pin);
  await expect(greeting(page, name)).toBeHidden();
}

/**
 * Waits until the practice app has opened after a sign-in, on its first
 * screen. The address alone isn't enough: it changes while the page is still
 * loading, and Next.js, as it starts, writes back the address the page
 * opened with, which undoes a jump to a "#…" address made meanwhile.
 */
export async function practiceOpened(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/practice$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.practice.subjects.title,
  );
}

/**
 * Opens the slip's link and signs in for the first time, choosing a PIN;
 * the practice app is open when it returns.
 */
export async function firstSignIn(page: Page, slip: ShownSlip, name: string) {
  await page.goto(`/sign-in#${digitsOf(slip)}`);
  await expect(greeting(page, name)).toBeVisible();
  await tap(page, slip.pin);
  await expect(
    page.getByRole("heading", { name: signInText.choose.heading }),
  ).toBeVisible();
  await tap(page, ownPin(slip));
  await tap(page, ownPin(slip));
  await practiceOpened(page);
}

/** On a class page: adds the class's math, grade 7, the sample's subject. */
export async function addMath7(page: Page): Promise<void> {
  const classText = ar.teacher.class;
  await page
    .getByLabel(classText.subjectLabel)
    .selectOption({ label: MATH_7_LABEL });
  await page.getByRole("button", { name: classText.add }).click();
  await expect(page.getByText(classText.allAdded)).toBeVisible();
}

/** How the teacher's pages name the sample's subject. */
export const MATH_7_LABEL = ["الرياضيات", gradeName(7)].join(
  ar.common.separator,
);
