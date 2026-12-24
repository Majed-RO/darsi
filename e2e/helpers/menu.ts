import type { Locator, Page } from "@playwright/test";

import { ar } from "@/messages/ar";

/**
 * Opens the side menu from the header. Right after a page loads, first wait
 * for something only its code draws, such as its title: the button is there
 * before the page's code has started, and a tap on it then does nothing.
 */
export async function openMenu(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: ar.menu.open }).click();
  return page.getByRole("dialog", { name: ar.menu.title });
}

/** The student's name in the header; the closed menu, hidden, has it too. */
export function headerName(page: Page, name: string): Locator {
  return page
    .getByRole("banner")
    .getByText(name, { exact: true })
    .filter({ visible: true });
}

/** Signs the student out, or switches student: the phone's list opens. */
export async function signOut(page: Page): Promise<void> {
  const menu = await openMenu(page);
  await menu.getByRole("link", { name: ar.practice.student.signOut }).click();
}
