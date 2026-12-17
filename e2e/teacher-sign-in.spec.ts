import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

import { clerkLocalization } from "@/app/(teacher)/clerk-localization";
import { ar } from "@/messages/ar";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { TEST_CODE, TEST_USERS } from "./helpers/teachers";

// Journey 1, first part: teacher sign-in through Clerk's development
// instance, with its test users (e2e/global-setup.ts). Clerk downloads its
// screens from its own servers, so the tests wait for it (clerk.loaded)
// before looking for them.

test("a signed-out visit to the teacher pages goes to the teacher sign-in page, in Arabic, right to left", async ({
  page,
}) => {
  await setupClerkTestingToken({ page });
  await page.goto("/teacher");

  await expect(page).toHaveURL(/^[^?]*\/teacher\/sign-in(\?|$)/);
  await clerk.loaded({ page });
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(
    page.getByRole("heading", { name: ar.teacherSignIn.title }),
  ).toBeVisible();
  await expect(page.getByLabel(ar.teacherSignIn.emailLabel)).toBeVisible();
  await expectNoSeriousA11yProblems(page);
});

test("an allowed teacher signs in with the emailed code and reaches the teacher's home", async ({
  page,
}) => {
  await setupClerkTestingToken({ page });
  await page.goto("/teacher");
  await clerk.loaded({ page });

  await page
    .getByLabel(ar.teacherSignIn.emailLabel)
    .fill(TEST_USERS.teacher.email);
  // Clerk shows the code boxes before its request that sends the code has
  // returned, and refuses a code typed before then as if none had been sent.
  // A person reading the email is never that fast; the test waits for it.
  const codeSent = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith("/prepare_first_factor"),
  );
  await page
    .getByRole("button", {
      name: clerkLocalization.formButtonPrimary,
      exact: true,
    })
    .click();

  // The code boxes run left to right, like the code in the email.
  const codeBoxes = page.locator(".cl-otpCodeFieldInputs");
  await expect(codeBoxes).toBeVisible();
  await expect(codeBoxes).toHaveCSS("direction", "ltr");
  expect((await codeSent).ok(), "Clerk sent the code").toBe(true);
  await page.keyboard.type(TEST_CODE);

  await expect(page).toHaveURL("/teacher");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.teacher.title,
  );
  await expect(page.getByText(TEST_USERS.teacher.firstName)).toBeVisible();
  await expectNoSeriousA11yProblems(page);
});

test("someone Clerk signs in who isn't on the allowlist is refused, and can sign out", async ({
  page,
}) => {
  await page.goto("/teacher/sign-in");
  await clerk.signIn({ page, emailAddress: TEST_USERS.outsider.email });

  await page.goto("/teacher");
  await expect(page).toHaveURL("/teacher/not-allowed");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.teacher.notAllowed.title,
  );
  await expectNoSeriousA11yProblems(page);

  await page.getByRole("button", { name: ar.teacher.signOut }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/teacher");
  await expect(page).toHaveURL(/^[^?]*\/teacher\/sign-in(\?|$)/);
});

test("the home page and the student pages never contact Clerk", async ({
  page,
}) => {
  const clerkRequests: string[] = [];
  page.on("request", (request) => {
    const host = new URL(request.url()).hostname;
    if (/(^|\.)(clerk\.com|clerk\.dev|accounts\.dev)$/.test(host)) {
      clerkRequests.push(request.url());
    }
  });

  for (const path of ["/", "/sign-in", "/practice"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }

  expect(clerkRequests).toEqual([]);
});
