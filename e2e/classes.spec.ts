import { randomUUID } from "node:crypto";

import { clerk } from "@clerk/testing/playwright";
import { expect, type Page, test } from "@playwright/test";

import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { TEST_USERS } from "./helpers/teachers";

// Journey 1, second part: the teacher creates a class and adds its Math
// subject. Journey 8: another teacher who opens that class's address gets the
// not-found page. The test teachers' data stays in the local database between
// runs, so every class gets a name of its own.

const text = ar.teacher.classes;
const MATH_7 = ["الرياضيات", gradeName(7)].join(ar.common.separator);

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/teacher/sign-in");
  await clerk.signIn({ page, emailAddress: email });
  await page.goto("/teacher");
}

/** Creates a class from the teacher's home; resolves with its name. */
async function createClass(page: Page): Promise<string> {
  const name = `سابع ${randomUUID().slice(0, 8)}`;
  await page.getByLabel(text.nameLabel).fill(name);
  await page.getByLabel(text.gradeLabel).selectOption({ label: gradeName(7) });
  await page.getByRole("button", { name: text.create }).click();
  await expect(page).toHaveURL(/\/teacher\/classes\/[a-z0-9]+$/);
  return name;
}

test("a teacher creates a class, adds its Math subject, and finds it on the home page", async ({
  page,
}) => {
  await signIn(page, TEST_USERS.teacher.email);
  await expect(
    page.getByRole("heading", { level: 2, name: text.title }),
  ).toBeVisible();
  await expectNoSeriousA11yProblems(page);

  const name = await createClass(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  // Next.js keeps the home page hidden in the document, with its form's
  // grade choices, so only the text on screen counts.
  await expect(
    page.getByText(gradeName(7), { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText(ar.teacher.class.noSubjects)).toBeVisible();
  await expectNoSeriousA11yProblems(page);

  await page
    .getByLabel(ar.teacher.class.subjectLabel)
    .selectOption({ label: MATH_7 });
  await page.getByRole("button", { name: ar.teacher.class.add }).click();
  await expect(page.getByRole("listitem")).toHaveText([MATH_7]);
  // Math for grade 7 is the only content so far, so nothing is left to add.
  await expect(page.getByText(ar.teacher.class.allAdded)).toBeVisible();

  await page.getByRole("link", { name: ar.teacher.class.back }).click();
  await expect(page).toHaveURL("/teacher");
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
});

test("the new class form says what to fix, keeps what was typed, and starts empty after a class is created", async ({
  page,
}) => {
  await signIn(page, TEST_USERS.teacher.email);
  const nameField = page.getByLabel(text.nameLabel);
  const gradeField = page.getByLabel(text.gradeLabel);
  const create = page.getByRole("button", { name: text.create });
  const name = `سابع ${randomUUID().slice(0, 8)}`;

  await create.click();
  await expect(page.getByText(text.errors.name)).toBeVisible();
  await expect(page.getByText(text.errors.grade)).toBeVisible();
  await expect(nameField).toHaveAttribute("aria-invalid", "true");
  await expectNoSeriousA11yProblems(page);

  // A refused grade keeps the typed name, and a refused name the chosen grade.
  await nameField.fill(name);
  await create.click();
  await expect(page.getByText(text.errors.grade)).toBeVisible();
  await expect(page.getByText(text.errors.name)).toBeHidden();
  await expect(nameField).toHaveValue(name);
  await expect(page).toHaveURL("/teacher");

  await nameField.fill("");
  await gradeField.selectOption({ label: gradeName(7) });
  await create.click();
  await expect(page.getByText(text.errors.name)).toBeVisible();
  await expect(page.getByText(text.errors.grade)).toBeHidden();
  await expect(gradeField).toHaveValue("7");

  // The grade is still chosen: only the name is needed now.
  await nameField.fill(name);
  await create.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);

  await page.getByRole("link", { name: ar.teacher.class.back }).click();
  await expect(page.getByRole("link", { name })).toBeVisible();
  await expect(nameField).toHaveValue("");
  await expect(gradeField).toHaveValue("");
  await expect(page.getByText(text.errors.grade)).toBeHidden();
});

test("another teacher who opens the class's address gets the not-found page", async ({
  page,
}) => {
  // Two sign-ins, each waiting for Clerk's screens to load.
  test.slow();
  await signIn(page, TEST_USERS.teacher.email);
  const name = await createClass(page);
  const classUrl = page.url();
  await clerk.signOut({ page });

  await signIn(page, TEST_USERS.secondTeacher.email);
  await expect(page.getByRole("link", { name })).toBeHidden();
  await page.goto(classUrl);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.notFound.title,
  );
  await expect(page.getByText(name)).toBeHidden();
  await expectNoSeriousA11yProblems(page);
});

test("an address that doesn't exist gets the Arabic not-found page", async ({
  page,
}) => {
  const response = await page.goto("/no-such-page");

  expect(response?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.notFound.title,
  );
  await expect(page).toHaveTitle(`${ar.notFound.title} · ${ar.app.name}`);
  await page.getByRole("link", { name: ar.notFound.home }).click();
  await expect(page).toHaveURL("/");
});
