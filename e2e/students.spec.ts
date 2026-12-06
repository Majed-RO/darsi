import { clerk } from "@clerk/testing/playwright";
import { expect, type Page, test } from "@playwright/test";

import { ar } from "@/messages/ar";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { createClass, signIn } from "./helpers/classes";
import { TEST_USERS } from "./helpers/teachers";

// Journey 1, completed: the teacher adds students and gets each one's slip
// once, then resets a PIN and deletes a student. The names are synthetic, and
// each test makes its own class, so a name is never taken by an earlier run.

const text = ar.teacher.students;
const slipText = ar.teacher.slip;
const studentText = ar.teacher.student;

type ShownSlip = { code: string; pin: string };

/** The slip on screen: checks what it shows and reads its code and PIN. */
async function readSlip(page: Page, name: string): Promise<ShownSlip> {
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

async function addStudent(page: Page, name: string): Promise<void> {
  await page.getByLabel(text.nameLabel).fill(name);
  await page.getByRole("button", { name: text.add }).click();
}

/** The class page's list of students, as "name code" lines. */
function studentList(page: Page) {
  return page.getByRole("list", { name: text.title });
}

test("a teacher adds students and gets each one's slip once", async ({
  page,
}) => {
  test.slow();
  await signIn(page, TEST_USERS.teacher.email);
  await createClass(page);
  const classUrl = page.url();
  await expect(page.getByText(text.empty)).toBeVisible();

  // The first student: the slip takes the form's place.
  await addStudent(page, "ليلى");
  const layla = await readSlip(page, "ليلى");
  await expect(page.getByRole("button", { name: text.add })).toBeHidden();
  await expectNoSeriousA11yProblems(page);

  // "Done" brings the form back, and the student is listed with the code.
  await page.getByRole("button", { name: slipText.done }).click();
  await expect(page.getByRole("region", { name: slipText.title })).toBeHidden();
  await expect(studentList(page).getByRole("listitem")).toHaveText([
    `ليلى${layla.code}`,
  ]);
  await expect(page.getByText(layla.pin, { exact: true })).toHaveCount(0);

  // The same name in another spelling is refused, and the message names the
  // classmate as she's spelled in the class.
  const nameField = page.getByLabel(text.nameLabel);
  await addStudent(page, "ليلي");
  await expect(page.locator("#student-name-error")).toHaveText(
    `${text.nameTaken.before}ليلى${text.nameTaken.after}`,
  );
  await expect(nameField).toHaveValue("ليلي");
  await expect(nameField).toHaveAttribute("aria-invalid", "true");
  await expectNoSeriousA11yProblems(page);

  // Editing the name clears the refusal, which was about the name before.
  await nameField.fill("ليلى م");
  await expect(page.locator("#student-name-error")).toBeHidden();
  await expect(nameField).not.toHaveAttribute("aria-invalid");
  await expect(page.getByText(text.nameHint)).toBeVisible();

  // The next refusal shows again.
  await addStudent(page, "  ");
  await expect(page.getByText(text.errors["name-empty"])).toBeVisible();

  // A reload doesn't bring a slip back: its PIN is gone for good.
  await addStudent(page, "سامي");
  const sami = await readSlip(page, "سامي");
  await page.reload();
  await expect(page.getByRole("region", { name: slipText.title })).toBeHidden();
  await expect(page.getByText(sami.pin, { exact: true })).toHaveCount(0);

  // Nor does leaving the page and coming back, although Next.js keeps the
  // page it leaves, hidden, with its state.
  await addStudent(page, "رنا");
  const rana = await readSlip(page, "رنا");
  await page.getByRole("link", { name: ar.teacher.class.back }).click();
  await expect(page).toHaveURL("/teacher");
  await page.goBack();
  await expect(page).toHaveURL(classUrl);
  await expect(page.getByLabel(text.nameLabel)).toBeVisible();
  await expect(page.getByText(rana.pin, { exact: true })).toHaveCount(0);

  await expect(studentList(page).getByRole("listitem")).toHaveText([
    `ليلى${layla.code}`,
    `سامي${sami.code}`,
    `رنا${rana.code}`,
  ]);
  // Three different codes.
  expect(new Set([layla.code, sami.code, rana.code]).size).toBe(3);
});

test("a teacher resets a student's PIN, then deletes the student", async ({
  page,
}) => {
  test.slow();
  await signIn(page, TEST_USERS.teacher.email);
  await createClass(page);
  const classUrl = page.url();
  await addStudent(page, "يوسف");
  const first = await readSlip(page, "يوسف");
  await page.getByRole("button", { name: slipText.done }).click();
  await addStudent(page, "هدى");
  await page.getByRole("button", { name: slipText.done }).click();

  // The student's page shows the code, never a PIN.
  await studentList(page).getByRole("link", { name: /يوسف/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("يوسف");
  // The class page, hidden in the document, lists the code too.
  await expect(
    page.getByText(first.code, { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText(first.pin, { exact: true })).toHaveCount(0);
  await expectNoSeriousA11yProblems(page);
  const studentUrl = page.url();

  // A reset asks first; cancelling changes nothing.
  await page.getByRole("button", { name: studentText.reset }).click();
  await expect(page.getByText(studentText.resetConfirm)).toBeVisible();
  await page.getByRole("button", { name: studentText.cancel }).click();
  await expect(
    page.getByRole("button", { name: studentText.reset }),
  ).toBeVisible();

  // A reset still running when the teacher leaves never shows its slip
  // later. React holds the navigation until the reset's answer arrives, then
  // shows the class page and hides this one, slip and all. The request is
  // held back until the teacher has tapped "back", so the tap always comes
  // first.
  const held = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  await page.route(studentUrl, async (route) => {
    if (route.request().method() === "POST") {
      held.resolve();
      await released.promise;
    }
    await route.continue();
  });
  const answer = page.waitForResponse(
    (response) => response.request().method() === "POST",
  );
  await page.getByRole("button", { name: studentText.reset }).click();
  await page.getByRole("button", { name: studentText.resetYes }).click();
  await held.promise;
  await page.getByRole("link", { name: studentText.back }).click();
  released.resolve();
  await answer;
  await expect(page).toHaveURL(classUrl);
  await page.unroute(studentUrl);
  await page.goBack();
  await expect(page).toHaveURL(studentUrl);
  await expect(
    page.getByRole("button", { name: studentText.reset }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: slipText.title })).toBeHidden();

  // Confirmed, it gives a new slip with the same code.
  await page.getByRole("button", { name: studentText.reset }).click();
  await page.getByRole("button", { name: studentText.resetYes }).click();
  const reset = await readSlip(page, "يوسف");
  expect(reset.code).toBe(first.code);
  await expectNoSeriousA11yProblems(page);
  await page.getByRole("button", { name: slipText.done }).click();
  await expect(
    page.getByRole("button", { name: studentText.reset }),
  ).toBeVisible();

  // Deleting asks first, and cancelling returns to the student.
  await page.getByRole("link", { name: studentText.deleteLink }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.teacher.deleteStudent.title,
  );
  await expect(page.getByText(ar.teacher.deleteStudent.phone)).toBeVisible();
  await expectNoSeriousA11yProblems(page);
  await page
    .getByRole("link", { name: ar.teacher.deleteStudent.cancel })
    .click();
  await expect(page).toHaveURL(studentUrl);

  // Confirmed, the student is gone from the class, and their address too.
  await page.getByRole("link", { name: studentText.deleteLink }).click();
  await page
    .getByRole("button", { name: ar.teacher.deleteStudent.confirm })
    .click();
  await expect(page).toHaveURL(classUrl);
  await expect(studentList(page).getByRole("listitem")).toHaveText([/^هدى/]);

  await page.goto(studentUrl);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.notFound.title,
  );
});

test("another teacher who opens a student's address gets the not-found page", async ({
  page,
}) => {
  // Two sign-ins, each waiting for Clerk's screens to load.
  test.slow();
  await signIn(page, TEST_USERS.teacher.email);
  await createClass(page);
  await addStudent(page, "كريم");
  await page.getByRole("button", { name: slipText.done }).click();
  await studentList(page).getByRole("link", { name: /كريم/ }).click();
  const studentUrl = page.url();
  await clerk.signOut({ page });

  await signIn(page, TEST_USERS.secondTeacher.email);
  for (const url of [studentUrl, `${studentUrl}/delete`]) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      ar.notFound.title,
    );
    await expect(page.getByText("كريم")).toBeHidden();
  }
});
