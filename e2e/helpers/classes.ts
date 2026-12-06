import { randomUUID } from "node:crypto";

import { clerk } from "@clerk/testing/playwright";
import { expect, type Page } from "@playwright/test";

import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";

/** Signs a test teacher in without Clerk's screens, then opens their home. */
export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/teacher/sign-in");
  await clerk.signIn({ page, emailAddress: email });
  await page.goto("/teacher");
}

/**
 * Creates a grade 7 class from the teacher's home, which then opens it;
 * resolves with its name. The test teachers' data stays in the local database
 * between runs, so every class gets a name of its own.
 */
export async function createClass(page: Page): Promise<string> {
  const text = ar.teacher.classes;
  const name = `سابع ${randomUUID().slice(0, 8)}`;
  await page.getByLabel(text.nameLabel).fill(name);
  await page.getByLabel(text.gradeLabel).selectOption({ label: gradeName(7) });
  await page.getByRole("button", { name: text.create }).click();
  await expect(page).toHaveURL(/\/teacher\/classes\/[a-z0-9]+$/);
  return name;
}
