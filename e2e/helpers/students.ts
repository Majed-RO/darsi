import { expect, type Page } from "@playwright/test";

import { ar } from "@/messages/ar";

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
