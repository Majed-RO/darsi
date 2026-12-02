import { expect, test } from "@playwright/test";

import { expectNoSeriousA11yProblems } from "./helpers/axe";

test("the home page loads on a phone, with no serious accessibility problems", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Darsi");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoSeriousA11yProblems(page);
});
