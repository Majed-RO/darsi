import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Fails the test if the page has serious or critical accessibility problems. */
export async function expectNoSeriousA11yProblems(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter(
    ({ impact }) => impact === "serious" || impact === "critical",
  );
  expect(
    serious.map(
      ({ id, help, nodes }) => `${id}: ${help} (${nodes.length} elements)`,
    ),
  ).toEqual([]);
}
