import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** The page's serious or critical accessibility problems. */
async function seriousProblems(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter(
    ({ impact }) => impact === "serious" || impact === "critical",
  );
}

/**
 * Fails the test if the page has serious or critical accessibility problems.
 *
 * Next.js puts a page's <title> in the server's response, so while a
 * navigation or refresh is still arriving, the page can have none for a
 * moment. A missing title is checked again once the page has one; a page
 * that never gets a title still fails, on the wait.
 */
export async function expectNoSeriousA11yProblems(page: Page): Promise<void> {
  let serious = await seriousProblems(page);
  if (serious.some(({ id }) => id === "document-title")) {
    await expect(page, "the page gets a <title>").toHaveTitle(/\S/);
    serious = await seriousProblems(page);
  }
  expect(
    serious.map(
      ({ id, help, nodes }) => `${id}: ${help} (${nodes.length} elements)`,
    ),
  ).toEqual([]);
}
