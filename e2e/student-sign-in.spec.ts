import { expect, type Page, test } from "@playwright/test";

import { toArabicIndicDigits } from "@/domain/digits";
import { isEasyPin } from "@/domain/pin";
import { ar } from "@/messages/ar";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { seedWaitingAnswers } from "./helpers/offline";
import { newStudents, type ShownSlip } from "./helpers/students";

// Journey 2: a student signs in on a phone with the slip's code and the
// temporary PIN, then chooses their own PIN. Each test's teacher makes a new
// class with synthetic names. The teacher and the students share one browser
// here: student pages never read the teacher's sign-in, and the teacher's
// pages never read the student's.

const text = ar.studentSignIn;

/** The PIN the student chooses: never the slip's temporary one. */
function ownPin(slip: ShownSlip): string {
  return slip.pin === "2580" ? "1357" : "2580";
}

/** Resolves when the server answers one of the sign-in page's actions. */
function serverAnswer(page: Page) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/sign-in",
  );
}

/** Types digits on Darsi's keypad. */
async function tap(page: Page, digits: string): Promise<void> {
  const keypad = page.getByRole("group", { name: text.keypad.label });
  for (const digit of digits) {
    await keypad.getByRole("button", { name: digit, exact: true }).click();
  }
}

/** The slip's code without its space, as in the slip's link. */
function digitsOf(slip: ShownSlip): string {
  return slip.code.replace(" ", "");
}

/** A PIN that isn't the slip's temporary one. */
function wrongPin(slip: ShownSlip): string {
  return slip.pin === "0000" ? "1111" : "0000";
}

/** The step's message (Next.js's route announcer is an alert too). */
function message(page: Page) {
  return page.getByRole("main").getByRole("alert");
}

function greeting(page: Page, name: string) {
  return page.getByRole("heading", { name: `${text.pin.greeting} ${name}` });
}

/** Opens the slip's link and signs in for the first time, choosing a PIN. */
async function firstSignIn(page: Page, slip: ShownSlip, name: string) {
  await page.goto(`/sign-in#${digitsOf(slip)}`);
  await expect(greeting(page, name)).toBeVisible();
  await tap(page, slip.pin);
  await expect(
    page.getByRole("heading", { name: text.choose.heading }),
  ).toBeVisible();
  await tap(page, ownPin(slip));
  await tap(page, ownPin(slip));
  await expect(page).toHaveURL(/\/practice$/);
}

/** The practice app's line that names the current student. */
function currentStudent(page: Page, name: string) {
  return page
    .locator("header")
    .getByText(name, { exact: true })
    .filter({ visible: true });
}

test("a student opens the slip's link, signs in with the temporary PIN and chooses their own", async ({
  page,
}) => {
  test.slow();
  const [slip] = await newStudents(page, "ليلى");

  // The link opens the PIN screen, which greets the student by first name.
  // The code then leaves the address.
  await page.goto(`/sign-in#${digitsOf(slip!)}`);
  await expect(greeting(page, "ليلى")).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expectNoSeriousA11yProblems(page);

  // The temporary PIN asks for a PIN of the student's own.
  await tap(page, slip!.pin);
  await expect(
    page.getByRole("heading", { name: text.choose.heading }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: text.pin.notYou }),
  ).toBeVisible();
  await expectNoSeriousA11yProblems(page);
  const errors = text.choose.errors;
  await tap(page, "1234");
  await expect(message(page)).toHaveText(errors.easy);
  // An easy PIN is refused before it's compared with the temporary one, and
  // the slip's PIN is itself an easy one in 24 draws out of 10,000.
  await tap(page, slip!.pin);
  await expect(message(page)).toHaveText(
    isEasyPin(slip!.pin) ? errors.easy : errors["same-as-temporary"],
  );

  // Typed twice; two different PINs start again.
  const own = ownPin(slip!);
  await tap(page, own);
  await expect(
    page.getByRole("heading", { name: text.choose.confirmHeading }),
  ).toBeVisible();
  await tap(page, own === "2580" ? "2581" : "1358");
  await expect(message(page)).toHaveText(errors.mismatch);
  await tap(page, own);
  await tap(page, own);

  // The practice app opens, naming the student.
  await expect(page).toHaveURL(/\/practice$/);
  await expect(currentStudent(page, "ليلى")).toBeVisible();

  // The sign-in page sends a signed-in student back to practice.
  await page.goto("/sign-in");
  await expect(page).toHaveURL(/\/practice$/);

  // Switching student: the phone lists the student, and tapping the name
  // opens the PIN screen with no code to type.
  await page.getByRole("link", { name: ar.practice.student.notYou }).click();
  await expect(
    page.getByRole("heading", { name: text.students.heading }),
  ).toBeVisible();
  await expectNoSeriousA11yProblems(page);
  await page.getByRole("button", { name: "ليلى" }).click();
  await expect(greeting(page, "ليلى")).toBeVisible();

  // The temporary PIN no longer works: the student is told it was replaced.
  await tap(page, slip!.pin);
  await expect(
    page.getByRole("heading", { name: text.alreadyReplaced.heading }),
  ).toBeVisible();
  await expect(message(page)).toHaveText(text.alreadyReplaced.body);
  await page.getByRole("button", { name: text.alreadyReplaced.back }).click();

  // Their own PIN does.
  await tap(page, own);
  await expect(page).toHaveURL(/\/practice$/);
  await expect(currentStudent(page, "ليلى")).toBeVisible();
});

test("a student types the code on the keypad, or pastes it in Arabic-Indic digits", async ({
  page,
}) => {
  test.slow();
  const [slip] = await newStudents(page, "سلمى");
  const field = page.getByLabel(text.code.label);

  // A phone that nobody signed in on asks for the code, even from a broken
  // link.
  await page.goto("/sign-in#%");
  await expect(
    page.getByRole("heading", { name: text.code.heading }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expectNoSeriousA11yProblems(page);

  // An unknown code tells nothing about anyone.
  const unknown = digitsOf(slip!).replace(/.$/, (d) => String((+d + 1) % 10));
  await tap(page, unknown);
  await expect(message(page)).toHaveText(text.code.unknown);

  // Typed on the keypad, the code is shown in two groups of four.
  await tap(page, digitsOf(slip!).slice(0, 5));
  await expect(field).toHaveValue(
    `${digitsOf(slip!).slice(0, 4)} ${digitsOf(slip!)[4]}`,
  );
  await tap(page, digitsOf(slip!).slice(5));
  await expect(greeting(page, "سلمى")).toBeVisible();

  // "Not you?" goes back; a code pasted in Arabic-Indic digits works too.
  await page.getByRole("button", { name: text.pin.notYou }).click();
  await field.fill(toArabicIndicDigits(slip!.code));
  await expect(greeting(page, "سلمى")).toBeVisible();
});

test("5 wrong PINs lock the student out", async ({ page }) => {
  test.slow();
  const [slip] = await newStudents(page, "منى");
  await page.goto(`/sign-in#${digitsOf(slip!)}`);
  await expect(greeting(page, "منى")).toBeVisible();
  const field = page.getByLabel(text.pin.label);
  const alert = message(page);

  /** Types a PIN and waits for the server's answer. */
  async function tryPin(pin: string) {
    const answered = serverAnswer(page);
    await tap(page, pin);
    await answered;
    await expect(field).toHaveValue("");
    await expect(field).toBeEnabled();
  }
  const wrongTry = () => tryPin(wrongPin(slip!));

  await wrongTry();
  await expect(alert).toHaveText(text.pin.wrong);
  await wrongTry();
  await expect(alert).toHaveText(text.pin.wrong);
  // From the 3rd, the tries left.
  await wrongTry();
  await expect(alert).toHaveText(`${text.pin.wrong}${text.pin.triesLeft.two}`);
  await wrongTry();
  await expect(alert).toHaveText(`${text.pin.wrong}${text.pin.triesLeft.one}`);
  await wrongTry();
  await expect(alert).toContainText(text.pin.locked);
  await expect(alert).toContainText("١٥");

  // Even the right PIN is refused until the lockout ends.
  await tryPin(slip!.pin);
  await expect(alert).toContainText(text.pin.locked);
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("switching student in one tab updates the practice app in another", async ({
  page,
  context,
}) => {
  test.slow();
  const [sara, huda] = await newStudents(page, "سارة", "هدى");

  await firstSignIn(page, sara!, "سارة");
  const saraId = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("darsi");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const id = await new Promise<unknown>((resolve) => {
      const get = db
        .transaction("device")
        .objectStore("device")
        .get("currentStudentId");
      get.onsuccess = () => resolve(get.result);
    });
    db.close();
    return id as string;
  });
  await seedWaitingAnswers(page, saraId, 2);

  // A second tab of the practice app shows Sara's waiting answers.
  const other = await context.newPage();
  await other.goto("/practice");
  await expect(currentStudent(other, "سارة")).toBeVisible();
  const status = other.getByRole("status");
  await expect(status).toHaveText(ar.sync.waiting.two);

  // Sara switches in the first tab: the second stops showing her.
  await page.getByRole("link", { name: ar.practice.student.notYou }).click();
  await expect(
    page.getByRole("heading", { name: text.students.heading }),
  ).toBeVisible();
  await expect(currentStudent(other, "سارة")).toBeHidden();
  await expect(status).not.toHaveText(ar.sync.waiting.two);

  // The phone's list keeps Sara's waiting answers.
  await expect(page.getByRole("button", { name: "سارة" })).toContainText(
    ar.sync.waiting.two,
  );

  // Huda signs in with a new code: the second tab now shows her, with none
  // of Sara's answers.
  await page.getByRole("button", { name: text.students.newCode }).click();
  await tap(page, digitsOf(huda!));
  await expect(greeting(page, "هدى")).toBeVisible();
  await tap(page, huda!.pin);
  await tap(page, ownPin(huda!));
  await tap(page, ownPin(huda!));
  await expect(page).toHaveURL(/\/practice$/);
  await expect(currentStudent(other, "هدى")).toBeVisible();
  await expect(status).toHaveText(ar.sync.allSent);
});

test("a phone that names a current student it has no record of opens the sign-in page", async ({
  page,
}) => {
  // Like a phone from before the store kept records of students. The page
  // has read the store, so it's created, before the test writes to it.
  await page.goto("/practice");
  const header = page.locator("header");
  await expect(header.getByText(ar.practice.student.nobody)).toBeVisible();
  await seedWaitingAnswers(page, "student-synthetic-1", 0);
  await page.reload();
  await expect(header.getByText(ar.practice.student.nobody)).toBeVisible();

  // The sign-in page asks for a code instead of sending the phone back.
  await header.getByRole("link", { name: ar.practice.student.signIn }).click();
  await expect(
    page.getByRole("heading", { name: text.code.heading }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);
});
